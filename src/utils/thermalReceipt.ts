import { AdminOrder } from '../types';
import { getOrderDeliveryFee, getOrderSubtotal } from './delivery';

export type ReceiptPaperWidth = '58mm' | '80mm';

export interface ThermalReceiptOptions {
  storeName?: string;
  paperWidth?: ReceiptPaperWidth;
  currencyCode?: string;
}

const PAPER_COLUMNS: Record<ReceiptPaperWidth, number> = {
  '58mm': 32,
  '80mm': 48,
};

const toAscii = (value: unknown): string => String(value ?? '')
  .replace(/₱/g, 'PHP')
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/[–—]/g, '-')
  .replace(/…/g, '...')
  .replace(/×/g, 'x')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\x20-\x7E\n]/g, '')
  .replace(/\r/g, '');

const singleLine = (value: unknown): string => toAscii(value).replace(/\s+/g, ' ').trim();

const wrapText = (value: string, maxWidth: number): string[] => {
  const width = Math.max(1, maxWidth);
  const words = singleLine(value).split(' ').filter(Boolean);
  const wrapped: string[] = [];
  let current = '';

  words.forEach((word) => {
    if (current && `${current} ${word}`.length > width) {
      wrapped.push(current);
      current = '';
    }

    if (word.length <= width) {
      current = current ? `${current} ${word}` : word;
      return;
    }

    if (current) {
      wrapped.push(current);
      current = '';
    }

    let remaining = word;
    while (remaining.length > width) {
      wrapped.push(remaining.slice(0, width));
      remaining = remaining.slice(width);
    }
    current = remaining;
  });

  if (current) wrapped.push(current);
  return wrapped.length > 0 ? wrapped : [''];
};

const centered = (value: string, width: number): string => {
  const text = singleLine(value).slice(0, width);
  const leftPadding = Math.max(0, Math.floor((width - text.length) / 2));
  return `${' '.repeat(leftPadding)}${text}`;
};

export const buildThermalReceipt = (
  order: AdminOrder,
  options: ThermalReceiptOptions = {},
): string => {
  const paperWidth = options.paperWidth ?? '58mm';
  const width = PAPER_COLUMNS[paperWidth];
  const storeName = singleLine(options.storeName || 'Afoodable Bites');
  const currencyCode = singleLine(options.currencyCode || 'PHP').toUpperCase() || 'PHP';
  const divider = '-'.repeat(width);
  const lines: string[] = [];
  const money = (value: number) => `${currencyCode} ${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const addWrapped = (value: unknown, prefix = '', continuation = '') => {
    const contentWidth = Math.max(1, Math.min(width - prefix.length, width - continuation.length));
    wrapText(singleLine(value), contentWidth).forEach((line, index) => {
      lines.push(`${index === 0 ? prefix : continuation}${line}`);
    });
  };

  const addTotal = (label: string, value: string) => {
    const gap = Math.max(1, width - label.length - value.length);
    lines.push(`${label}${' '.repeat(gap)}${value}`);
  };

  lines.push(centered(storeName.toUpperCase(), width));
  lines.push(centered('Always Serving Hot!', width));
  lines.push(divider);
  lines.push(centered(`ORDER ${order.id}`, width));
  addWrapped('Date', order.createdAt ? new Date(order.createdAt).toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }) : '-');
  addWrapped('Status', order.status.toUpperCase());
  lines.push(divider);
  addWrapped('Customer', order.customerName);
  addWrapped('Contact', order.contactNumber);

  const service = order.serviceType === 'dine-in'
    ? 'Dine-In'
    : order.serviceType === 'pickup' ? 'Pickup' : 'Delivery';
  addWrapped('Service', service);

  if (order.serviceType === 'delivery' && order.address) {
    addWrapped(`Address: ${order.address}`, '', '  ');
    if (order.landmark) addWrapped(`Landmark: ${order.landmark}`, '', '  ');
  }
  if (order.serviceType === 'pickup' && order.pickupTime) {
    addWrapped('Pickup', order.pickupTime);
  }

  lines.push(divider);
  lines.push('ITEMS ORDERED');
  lines.push(divider);

  order.items.forEach((item) => {
    const amount = money(item.totalPrice * item.quantity);
    const amountSuffix = ` ${amount}`;
    const nameWidth = Math.max(1, width - amountSuffix.length);
    const nameLines = wrapText(`${item.quantity}x ${item.name}`, nameWidth);

    nameLines.forEach((line, index) => {
      lines.push(index === nameLines.length - 1
        ? `${line.padEnd(nameWidth)}${amountSuffix}`
        : line);
    });

    if (item.selectedVariation) addWrapped(item.selectedVariation.name, '  ', '  ');
    if (item.selectedVariations?.length) {
      addWrapped(item.selectedVariations.map((variation) => variation.name).join(' + '), '  ', '  ');
    }
    if (item.selectedAddOns?.length) {
      addWrapped(item.selectedAddOns.map((addOn) => (
        `${addOn.name}${addOn.quantity && addOn.quantity > 1 ? ` x${addOn.quantity}` : ''}`
      )).join(', '), '+ ', '  ');
    }
  });

  lines.push(divider);
  addTotal('SUBTOTAL', money(getOrderSubtotal(order)));
  if (order.serviceType === 'delivery') {
    const deliveryFee = getOrderDeliveryFee(order);
    addTotal('DELIVERY', deliveryFee === 0 ? 'FREE' : money(deliveryFee));
  }
  lines.push(divider);
  addTotal('TOTAL', money(order.total));
  lines.push(divider);
  addWrapped('Payment', order.paymentMethod);
  if (order.paymentSenderName) addWrapped('Sender', order.paymentSenderName);
  if (order.paymentReferenceNumber) addWrapped('Ref No.', order.paymentReferenceNumber);
  if (order.notes) {
    lines.push(divider);
    addWrapped(`Note: ${order.notes}`, '', '  ');
  }

  lines.push(divider);
  lines.push(centered(`Thank you for ordering from`, width));
  lines.push(centered(`${storeName}!`, width));
  lines.push(centered('Please come again.', width));

  return lines.join('\n');
};

export const encodeThermalReceipt = (receipt: string): Uint8Array => {
  const printerSetup = '\x1B@\x1B32\x1B21\x00\x1B61\x00';
  const content = `${printerSetup}${receipt}\r\n\r\n\r\n`;
  return new TextEncoder().encode(content);
};

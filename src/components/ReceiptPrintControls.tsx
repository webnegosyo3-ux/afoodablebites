import React, { useState } from 'react';
import { AlertCircle, Bluetooth, CheckCircle2, FileText, Loader2, Printer } from 'lucide-react';
import { AdminOrder } from '../types';
import { isThermalPrintingSupported, useThermalPrinter } from '../hooks/useThermalPrinter';
import { buildThermalReceipt, ReceiptPaperWidth } from '../utils/thermalReceipt';

interface ReceiptPrintControlsProps {
  order: AdminOrder;
  storeName?: string;
  currencyCode?: string;
}

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const ReceiptPrintControls: React.FC<ReceiptPrintControlsProps> = ({
  order,
  storeName = 'Afoodable Bites',
  currencyCode = 'PHP',
}) => {
  const printer = useThermalPrinter();
  const [paperWidth, setPaperWidth] = useState<ReceiptPaperWidth>('58mm');
  const [printed, setPrinted] = useState(false);
  const [printWindowError, setPrintWindowError] = useState<string | null>(null);
  const supported = isThermalPrintingSupported();
  const receipt = buildThermalReceipt(order, { storeName, paperWidth, currencyCode });
  const visibleError = printWindowError || printer.error;

  const handleConnect = async () => {
    setPrinted(false);
    setPrintWindowError(null);
    await printer.connect();
  };

  const handleThermalPrint = async () => {
    setPrinted(false);
    setPrintWindowError(null);
    const success = await printer.print(receipt);
    setPrinted(success);
  };

  const handleBrowserPrint = () => {
    setPrintWindowError(null);
    setPrinted(false);
    printer.clearError();

    const printWindow = window.open('', '_blank', 'width=440,height=720');
    if (!printWindow) {
      setPrintWindowError('The print window was blocked. Allow pop-ups for this site, then try again.');
      return;
    }

    const safeStoreName = escapeHtml(storeName);
    const safeOrderId = escapeHtml(order.id);
    const safeReceipt = escapeHtml(receipt);
    printWindow.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Receipt ${safeOrderId}</title>
    <style>
      @page { margin: 6mm; }
      body { margin: 0; padding: 16px; color: #000; background: #fff; }
      main { max-width: 380px; margin: 0 auto; }
      h1 { margin: 0 0 4px; text-align: center; font: 700 18px Arial, sans-serif; }
      p { margin: 0 0 16px; text-align: center; font: 12px Arial, sans-serif; }
      pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 12px/1.45 'Courier New', monospace; }
      @media print { body { padding: 0; } main { max-width: none; } h1, p { display: none; } }
    </style>
  </head>
  <body>
    <main>
      <h1>${safeStoreName}</h1>
      <p>Order receipt ${safeOrderId}</p>
      <pre>${safeReceipt}</pre>
    </main>
  </body>
</html>`);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      if (!printWindow.closed) printWindow.print();
    }, 250);
  };

  const statusLabel = printer.status === 'connected'
    ? 'Connected'
    : printer.status === 'printing'
      ? 'Printing'
      : printer.status === 'connecting' ? 'Connecting' : 'Not connected';

  return (
    <section className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3" aria-labelledby="thermal-printer-title">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Bluetooth className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 id="thermal-printer-title" className="font-black text-zinc-900 text-sm">Thermal Bluetooth Printer</h3>
            <p className="text-[11px] text-zinc-500">ESC/POS receipt printing</p>
          </div>
        </div>
        <span className={`px-2 py-1 rounded-full text-[10px] font-bold flex-shrink-0 ${
          printer.status === 'connected'
            ? 'bg-emerald-50 text-emerald-700'
            : printer.status === 'printing'
              ? 'bg-blue-50 text-blue-700'
              : printer.status === 'connecting'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-zinc-100 text-zinc-500'
        }`}>
          {statusLabel}
        </span>
      </div>

      {!supported ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 leading-relaxed">
          Web Bluetooth needs Chrome or Edge with HTTPS (or localhost). iPhone/Safari can still use Print / Save as PDF below.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1">Paper Size</span>
              <select
                value={paperWidth}
                onChange={(event) => {
                  setPaperWidth(event.target.value as ReceiptPaperWidth);
                  setPrinted(false);
                }}
                disabled={printer.isBusy}
                className="w-full px-2.5 py-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
              >
                <option value="58mm">58 mm</option>
                <option value="80mm">80 mm</option>
              </select>
            </label>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1">Printer</span>
              <p className="px-2.5 py-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-semibold text-zinc-800 truncate" title={printer.deviceName || undefined}>
                {printer.deviceName || 'Not selected'}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            {printer.isConnected ? (
              <button
                type="button"
                onClick={printer.disconnect}
                disabled={printer.isBusy}
                className="px-3 py-2.5 rounded-xl border border-zinc-200 text-zinc-600 text-xs font-bold hover:bg-zinc-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnect}
                disabled={printer.isBusy}
                className="flex-1 px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black transition flex items-center justify-center space-x-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {printer.status === 'connecting'
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <Bluetooth className="w-4 h-4" />}
                <span>{printer.status === 'connecting' ? 'Connecting...' : 'Connect Printer'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleThermalPrint}
              disabled={!printer.isConnected || printer.isBusy}
              className="flex-[1.5] px-3 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-black transition flex items-center justify-center space-x-1.5 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed"
            >
              {printer.status === 'printing'
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Printer className="w-4 h-4" />}
              <span>{printer.status === 'printing' ? 'Printing...' : 'Print Receipt'}</span>
            </button>
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Pair the printer in your device settings first, then select it above. Make sure it is loaded with {paperWidth === '58mm' ? '58' : '80'} mm paper.
          </p>
        </>
      )}

      {visibleError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{visibleError}</span>
        </div>
      )}

      {printed && (
        <div role="status" className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs font-bold text-emerald-700 flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>Receipt sent to {printer.deviceName}.</span>
        </div>
      )}

      <div className="pt-3 border-t border-zinc-100 space-y-2">
        <button
          type="button"
          onClick={handleBrowserPrint}
          disabled={printer.status === 'printing'}
          className="w-full py-2.5 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-bold hover:bg-zinc-50 transition flex items-center justify-center space-x-2 disabled:opacity-50"
        >
          <FileText className="w-4 h-4" />
          <span>Print / Save as PDF</span>
        </button>
        <p className="text-[11px] text-zinc-400 text-center">Fallback for regular printers and devices without Web Bluetooth.</p>
      </div>
    </section>
  );
};

export default ReceiptPrintControls;

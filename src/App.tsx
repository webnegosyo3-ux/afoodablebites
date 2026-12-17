import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { useCart } from './hooks/useCart';
import Header from './components/Header';
import SubNav from './components/SubNav';
import Menu from './components/Menu';
import Cart from './components/Cart';
import Checkout from './components/Checkout';
import FloatingCartButton from './components/FloatingCartButton';
import AdminDashboard from './components/AdminDashboard';
import DeliveryRiderPage from './components/DeliveryRiderPage';
import WelcomePage from './components/WelcomePage';
import AnnouncementPopup from './components/AnnouncementPopup';
import { useMenu } from './hooks/useMenu';
import { useSiteSettings } from './hooks/useSiteSettings';
import { Clock } from 'lucide-react';

function MainApp() {
  const cart = useCart();
  const { menuItems } = useMenu();
  const { siteSettings } = useSiteSettings();
  // Starts on pure 'welcome' page first (no header, no footer)
  const [currentView, setCurrentView] = useState<'welcome' | 'menu' | 'cart' | 'checkout'>('welcome');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const handleViewChange = (view: 'welcome' | 'menu' | 'cart' | 'checkout') => {
    setCurrentView(view);
    if (view !== 'menu') setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCategoryClick = (categoryId: string) => {
    setSelectedCategory(categoryId);
  };

  // 1. Pure Welcome Page Only (No header, No footer)
  if (currentView === 'welcome') {
    return (
      <>
        <WelcomePage onOrderNow={() => handleViewChange('menu')} />
        <AnnouncementPopup />
      </>
    );
  }

  // 2. Ordering Flow (Header + Menus / Cart / Checkout)
  return (
    <div className="min-h-screen bg-zinc-100 font-inter text-zinc-900 selection:bg-amber-500 selection:text-white flex flex-col justify-between">
      {/* Top Header Section */}
      <Header 
        currentView={currentView}
        cartItemsCount={cart.getTotalItems()}
        onCartClick={() => handleViewChange('cart')}
        onMenuClick={() => handleViewChange('menu')}
        onHomeClick={() => handleViewChange('welcome')}
        selectedCategory={selectedCategory}
        onCategoryClick={(catId) => {
          handleCategoryClick(catId);
          if (currentView !== 'menu') handleViewChange('menu');
        }}
        onSearch={(q) => setSearchQuery(q)}
      />

      {/* Menu View (Header Section + All Menus) */}
      {currentView === 'menu' && (
        <div className="flex-1 animate-fade-in">
          {/* Category Tabs */}
          <SubNav 
            selectedCategory={selectedCategory}
            onCategoryClick={handleCategoryClick}
          />

          {/* All Menus */}
          <Menu 
            menuItems={menuItems}
            addToCart={cart.addToCart}
            cartItems={cart.cartItems}
            updateQuantity={cart.updateQuantity}
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
          />

          {/* Floating Cart Button */}
          <FloatingCartButton 
            itemCount={cart.getTotalItems()}
            onCartClick={() => handleViewChange('cart')}
          />
        </div>
      )}

      {/* Cart View */}
      {currentView === 'cart' && (
        <div className="flex-1 animate-fade-in">
          <Cart 
            cartItems={cart.cartItems}
            updateQuantity={cart.updateQuantity}
            removeFromCart={cart.removeFromCart}
            clearCart={cart.clearCart}
            getTotalPrice={cart.getTotalPrice}
            onContinueShopping={() => handleViewChange('menu')}
            onCheckout={() => handleViewChange('checkout')}
            addToCart={cart.addToCart}
          />
        </div>
      )}

      {/* Checkout View */}
      {currentView === 'checkout' && (
        <div className="flex-1 animate-fade-in">
          <Checkout 
            cartItems={cart.cartItems}
            totalPrice={cart.getTotalPrice()}
            onBack={() => handleViewChange('cart')}
            onOrderSuccess={() => {
              cart.clearCart();
              handleViewChange('welcome');
            }}
          />
        </div>
      )}

      {/* Mobile Footer with Store Hours */}
      {siteSettings.store_hours && (
        <footer className="md:hidden bg-zinc-950 border-t border-zinc-800 px-4 py-3 text-center text-xs text-zinc-300">
          <div className="inline-flex items-center justify-center space-x-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span className="font-semibold text-white">Store Hours:</span>
            <span>{siteSettings.store_hours}</span>
          </div>
        </footer>
      )}

      <AnnouncementPopup />
    </div>
  );
}

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<MainApp />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/delivery" element={<DeliveryRiderPage />} />
      </Routes>
    </Router>
  );
}

export default App;

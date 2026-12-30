import React from 'react';
import ReactDOM from 'react-dom/client';
import { MerchantPortal } from './MerchantPortal';
import { HostedCheckout } from './HostedCheckout';

const isPay = window.location.pathname.startsWith('/pay');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isPay ? (
      <HostedCheckout onBackMerchant={() => (window.location.href = '/')} />
    ) : (
      <MerchantPortal onBackGateway={() => (window.location.href = '/')} />
    )}
  </React.StrictMode>
);

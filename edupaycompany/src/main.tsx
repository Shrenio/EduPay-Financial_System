import React from 'react';
import ReactDOM from 'react-dom/client';
import { CompanyPortal } from './CompanyPortal';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CompanyPortal onBackGateway={() => (window.location.href = '/')} />
  </React.StrictMode>
);

import React from 'react';
import ReactDOM from 'react-dom/client';
import { LandingPage } from './LandingPage';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LandingPage
      onGoMerchant={() => (window.location.href = '/merchant')}
      onGoCompany={() => (window.location.href = '/edupaycompany')}
    />
  </React.StrictMode>
);

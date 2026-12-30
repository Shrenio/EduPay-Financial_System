import { useEffect, useState } from 'react';
import { LandingPage } from '../../landingpage/src/LandingPage';
import { MerchantPortal } from '../../merchant/src/MerchantPortal';
import { HostedCheckout } from '../../merchant/src/HostedCheckout';
import { CompanyPortal } from '../../edupaycompany/src/CompanyPortal';

type PortalType = 'LANDING' | 'COMPANY' | 'MERCHANT' | 'PAY';

function getPortalFromPath(): PortalType {
  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/edupaycompany') || path.startsWith('/admin')) return 'COMPANY';
  if (path.startsWith('/merchant')) return 'MERCHANT';
  if (path.startsWith('/pay')) return 'PAY';
  return 'LANDING';
}

export default function App() {
  const [portal, setPortal] = useState<PortalType>(getPortalFromPath);

  const navigate = (path: string, next: PortalType) => {
    window.history.pushState({}, '', path);
    setPortal(next);
  };

  useEffect(() => {
    const onPop = () => setPortal(getPortalFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (portal === 'COMPANY') {
    return <CompanyPortal onBackGateway={() => navigate('/', 'LANDING')} />;
  }
  if (portal === 'MERCHANT') {
    return <MerchantPortal onBackGateway={() => navigate('/', 'LANDING')} />;
  }
  if (portal === 'PAY') {
    return <HostedCheckout onBackMerchant={() => navigate('/merchant', 'MERCHANT')} />;
  }
  return (
    <LandingPage
      onGoMerchant={() => navigate('/merchant', 'MERCHANT')}
      onGoCompany={() => navigate('/edupaycompany', 'COMPANY')}
    />
  );
}

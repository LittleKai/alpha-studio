import { useTranslation } from '../i18n/context';
import WalletView from '../components/dashboard/views/WalletView';
import SEOHead from '../components/ui/SEOHead';

export default function WalletPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-[calc(100vh-64px)]">
            <SEOHead title={t('workflow.wallet.title')} description="" path="/wallet" noindex />
            <WalletView />
        </div>
    );
}

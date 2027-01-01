import { expect, it } from 'vitest';
import { buildVietQrUrl, isWalletTopup } from './paymentService';

it('only treats ALPHA + 6 characters as a wallet top-up', () => {
    expect(isWalletTopup({ transactionCode: 'ALPHAAB12CD' })).toBe(true);
    expect(isWalletTopup({ transactionCode: 'ALPHACRM-123456' })).toBe(false);
    expect(isWalletTopup({ transactionCode: 'CRM-AB12CD' })).toBe(false);
});

it('builds the same QR url format as the backend', () => {
    expect(buildVietQrUrl({ bankId: 'OCB', accountNumber: 'TEST000000' }, 20000, 'ALPHAAB12CD'))
        .toBe('https://img.vietqr.io/image/OCB-TEST000000-compact2.png?amount=20000&addInfo=ALPHAAB12CD');
});

import { describe, it, expect } from 'vitest';

import {
    CRM_MONTHLY_RENEWAL_PLAN,
    buildRenewalConfirmationDetails,
} from './crmSubscriptionRenewal';

describe('CRM_MONTHLY_RENEWAL_PLAN', () => {
    it('giữ đúng giá gói hiện hành: 10.000 Credits / 100.000đ / 1 tháng', () => {
        expect(CRM_MONTHLY_RENEWAL_PLAN.productId).toBe('crm_monthly');
        expect(CRM_MONTHLY_RENEWAL_PLAN.priceCredits).toBe(10000);
        expect(CRM_MONTHLY_RENEWAL_PLAN.priceVnd).toBe(100000);
        expect(CRM_MONTHLY_RENEWAL_PLAN.includedAiLimit).toBe(2000);
        expect(CRM_MONTHLY_RENEWAL_PLAN.durationLabel).toBe('1 tháng');
    });
});

describe('buildRenewalConfirmationDetails', () => {
    it('đủ credits thì trả canPayWithCredits và không thiếu đồng nào', () => {
        const result = buildRenewalConfirmationDetails(25000);
        expect(result.canPayWithCredits).toBe(true);
        expect(result.missingCredits).toBe(0);
    });

    it('vừa đúng số credits vẫn thanh toán được (biên)', () => {
        const result = buildRenewalConfirmationDetails(10000);
        expect(result.canPayWithCredits).toBe(true);
        expect(result.missingCredits).toBe(0);
    });

    it('thiếu credits thì tính đúng phần còn thiếu', () => {
        const result = buildRenewalConfirmationDetails(2000);
        expect(result.canPayWithCredits).toBe(false);
        expect(result.missingCredits).toBe(8000);
    });

    it('số dư 0 thì thiếu đúng bằng giá gói', () => {
        expect(buildRenewalConfirmationDetails(0).missingCredits).toBe(10000);
    });

    it('missingCredits không bao giờ âm', () => {
        expect(buildRenewalConfirmationDetails(999999).missingCredits).toBe(0);
    });

    it('bảng chi tiết nêu đúng thời hạn và hạn mức AI', () => {
        const rows = buildRenewalConfirmationDetails(25000).detailRows;
        expect(rows.some(row => row.value.includes('1 tháng'))).toBe(true);
        expect(rows.some(row => row.value.includes('2000 AI Credits'))).toBe(true);
        expect(rows.some(row => row.value.includes('10000 Credits hoặc 100.000đ'))).toBe(true);
    });
});

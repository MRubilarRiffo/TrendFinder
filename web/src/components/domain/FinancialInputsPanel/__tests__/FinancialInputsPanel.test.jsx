import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FinancialInputsPanel from '../FinancialInputsPanel.jsx';
import { DEFAULT_FINANCIAL_INPUTS } from '../constants.js';

describe('FinancialInputsPanel Component', () => {
    it('renderiza inicialmente los 9 inputs con los valores por defecto y etiquetas asociadas con useId', () => {
        const { container } = render(<FinancialInputsPanel onApplyParams={vi.fn()} />);

        const inputNames = [
            'shippingCostPrepaid',
            'cpaPrepaid',
            'desiredProfitPrepaid',
            'commissionPctPrepaid',
            'shippingCostCod',
            'cpaCod',
            'desiredProfitCod',
            'deliveryRatePctCod',
            'failedShippingCostCod'
        ];

        inputNames.forEach((name) => {
            const input = container.querySelector(`input[name="${name}"]`);
            expect(input).toBeInTheDocument();
            expect(input).toBeVisible();
            expect(input).toHaveValue(DEFAULT_FINANCIAL_INPUTS[name]);
            expect(input.id).toBeTruthy();
            expect(container.querySelector(`label[for="${input.id}"]`)).toBeInTheDocument();
        });
    });

    it('emite los parámetros con normalización porcentual exacta al enviar el formulario mediante useActionState', async () => {
        const user = userEvent.setup();
        const handleApply = vi.fn();

        const { container } = render(<FinancialInputsPanel onApplyParams={handleApply} />);

        const deliveryRateInput = container.querySelector('input[name="deliveryRatePctCod"]');
        await user.clear(deliveryRateInput);
        await user.type(deliveryRateInput, '80');

        const commissionInput = container.querySelector('input[name="commissionPctPrepaid"]');
        await user.clear(commissionInput);
        await user.type(commissionInput, '10');

        const submitBtn = screen.getByRole('button', { name: /Recalcular Precios/i });
        await user.click(submitBtn);

        await waitFor(() => {
            expect(handleApply).toHaveBeenCalledTimes(1);
        });

        expect(handleApply).toHaveBeenCalledWith(
            expect.objectContaining({
                deliveryRatePctCod: 0.8,
                commissionPctPrepaid: 0.1
            })
        );
    });

    it('sanitiza campos vacíos convirtiéndolos a 0 en lugar de NaN', async () => {
        const user = userEvent.setup();
        const handleApply = vi.fn();

        const { container } = render(<FinancialInputsPanel onApplyParams={handleApply} />);

        const cpaCodInput = container.querySelector('input[name="cpaCod"]');
        await user.clear(cpaCodInput);

        const submitBtn = screen.getByRole('button', { name: /Recalcular Precios/i });
        await user.click(submitBtn);

        await waitFor(() => {
            expect(handleApply).toHaveBeenCalledTimes(1);
        });

        expect(handleApply).toHaveBeenCalledWith(
            expect.objectContaining({
                cpaCod: 0
            })
        );
    });

    it('restablece los inputs y emite los parámetros por defecto al hacer clic en "Restablecer Defaults"', async () => {
        const user = userEvent.setup();
        const handleApply = vi.fn();

        const { container } = render(<FinancialInputsPanel onApplyParams={handleApply} />);

        const profitCodInput = container.querySelector('input[name="desiredProfitCod"]');
        await user.clear(profitCodInput);
        await user.type(profitCodInput, '35000');
        expect(profitCodInput).toHaveValue(35000);

        const resetBtn = screen.getByRole('button', { name: /Restablecer Defaults/i });
        await user.click(resetBtn);

        expect(profitCodInput).toHaveValue(DEFAULT_FINANCIAL_INPUTS.desiredProfitCod);
        expect(handleApply).toHaveBeenCalledWith(
            expect.objectContaining({
                desiredProfitCod: DEFAULT_FINANCIAL_INPUTS.desiredProfitCod,
                deliveryRatePctCod: DEFAULT_FINANCIAL_INPUTS.deliveryRatePctCod / 100,
                commissionPctPrepaid: DEFAULT_FINANCIAL_INPUTS.commissionPctPrepaid / 100
            })
        );
    });

    it('colapsa y expande el contenido con <Activity> preservando los valores editados y aria-expanded', async () => {
        const user = userEvent.setup();
        const { container } = render(<FinancialInputsPanel onApplyParams={vi.fn()} />);

        const shippingPrepaidInput = container.querySelector('input[name="shippingCostPrepaid"]');
        await user.clear(shippingPrepaidInput);
        await user.type(shippingPrepaidInput, '12500');
        expect(shippingPrepaidInput).toHaveValue(12500);

        const hideBtn = screen.getByRole('button', { name: /Ocultar/i });
        expect(hideBtn).toHaveAttribute('aria-expanded', 'true');
        await user.click(hideBtn);

        const showBtn = screen.getByRole('button', { name: /Configurar/i });
        expect(showBtn).toHaveAttribute('aria-expanded', 'false');
        expect(shippingPrepaidInput).not.toBeVisible();

        await user.click(showBtn);
        expect(screen.getByRole('button', { name: /Ocultar/i })).toHaveAttribute('aria-expanded', 'true');
        expect(shippingPrepaidInput).toBeVisible();
        expect(shippingPrepaidInput).toHaveValue(12500);
    });
});

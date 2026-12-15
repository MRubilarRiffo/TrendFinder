import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../../test/server.js';
import { mockFinancialDefaults } from '../../../../test/handlers.js';
import FinancialInputsPanel from '../FinancialInputsPanel.jsx';

describe('FinancialInputsPanel Component', () => {
    it('muestra SkeletonLoader al montar, carga defaults desde la API y valida los límites HTML', async () => {
        server.use(
            http.get('*/api/config/financial-defaults', () =>
                HttpResponse.json({
                    success: true,
                    data: {
                        ...mockFinancialDefaults,
                        commissionPctPrepaid: 0.0625
                    }
                })
            )
        );

        const { container } = render(<FinancialInputsPanel onApplyParams={vi.fn()} />);

        expect(screen.getByLabelText(/Cargando parámetros financieros/i)).toBeInTheDocument();

        await waitFor(() => {
            expect(container.querySelector('input[name="shippingCostPrepaid"]')).toBeInTheDocument();
        });

        const expectedUiValues = {
            shippingCostPrepaid: 5000,
            cpaPrepaid: 8000,
            desiredProfitPrepaid: 8000,
            commissionPctPrepaid: 6.25,
            shippingCostCod: 8000,
            cpaCod: 4000,
            desiredProfitCod: 8000,
            deliveryRatePctCod: 70,
            failedShippingCostCod: 8000
        };

        Object.entries(expectedUiValues).forEach(([name, expectedValue]) => {
            const input = container.querySelector(`input[name="${name}"]`);
            expect(input).toBeInTheDocument();
            expect(input).toBeVisible();
            expect(input).toHaveValue(expectedValue);
            expect(input.id).toBeTruthy();
            expect(container.querySelector(`label[for="${input.id}"]`)).toBeInTheDocument();
            expect(input).toHaveAttribute('min', name === 'deliveryRatePctCod' ? '1' : '0');
            if (name !== 'commissionPctPrepaid' && name !== 'deliveryRatePctCod') {
                expect(input).toHaveAttribute('step', 'any');
            }
        });

        expect(container.querySelector('input[name="commissionPctPrepaid"]')).toHaveAttribute('max', '99.9');
        expect(container.querySelector('input[name="deliveryRatePctCod"]')).toHaveAttribute('max', '100');
        expect(container.querySelector('input[name="deliveryRatePctCod"]')).toBeRequired();
    });

    it('muestra error explícito sin defaults locales y permite reintentar cuando falla la API', async () => {
        const user = userEvent.setup();
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        let shouldFail = true;

        server.use(
            http.get('*/api/config/financial-defaults', () => {
                if (shouldFail) {
                    return HttpResponse.json({ success: false }, { status: 500 });
                }
                return HttpResponse.json({ success: true, data: { ...mockFinancialDefaults } });
            })
        );

        const { container } = render(<FinancialInputsPanel onApplyParams={vi.fn()} />);

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent(/parámetros financieros/i);
        });
        expect(container.querySelector('input[name="shippingCostPrepaid"]')).not.toBeInTheDocument();

        shouldFail = false;
        const retryBtn = screen.getByRole('button', { name: /Reintentar/i });
        await user.click(retryBtn);

        await waitFor(() => {
            expect(container.querySelector('input[name="shippingCostPrepaid"]')).toHaveValue(5000);
        });

        consoleSpy.mockRestore();
    });

    it('emite los parámetros con normalización porcentual exacta al enviar el formulario mediante useActionState', async () => {
        const user = userEvent.setup();
        const handleApply = vi.fn();

        const { container } = render(<FinancialInputsPanel onApplyParams={handleApply} />);

        const deliveryRateInput = await waitFor(() => {
            const el = container.querySelector('input[name="deliveryRatePctCod"]');
            expect(el).toBeInTheDocument();
            return el;
        });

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

        const cpaCodInput = await waitFor(() => {
            const el = container.querySelector('input[name="cpaCod"]');
            expect(el).toBeInTheDocument();
            return el;
        });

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

    it('restablece los inputs a los defaults cargados de la API y los emite al hacer clic en "Restablecer Defaults"', async () => {
        const customApiDefaults = {
            ...mockFinancialDefaults,
            desiredProfitCod: 12000,
            commissionPctPrepaid: 0.08,
            deliveryRatePctCod: 0.75
        };

        server.use(
            http.get('*/api/config/financial-defaults', () =>
                HttpResponse.json({ success: true, data: customApiDefaults })
            )
        );

        const user = userEvent.setup();
        const handleApply = vi.fn();

        const { container } = render(<FinancialInputsPanel onApplyParams={handleApply} />);

        const profitCodInput = await waitFor(() => {
            const el = container.querySelector('input[name="desiredProfitCod"]');
            expect(el).toHaveValue(12000);
            return el;
        });

        await user.clear(profitCodInput);
        await user.type(profitCodInput, '35000');
        expect(profitCodInput).toHaveValue(35000);

        const resetBtn = screen.getByRole('button', { name: /Restablecer Defaults/i });
        await user.click(resetBtn);

        expect(profitCodInput).toHaveValue(12000);
        expect(container.querySelector('input[name="commissionPctPrepaid"]')).toHaveValue(8);
        expect(container.querySelector('input[name="deliveryRatePctCod"]')).toHaveValue(75);
        expect(handleApply).toHaveBeenCalledWith(customApiDefaults);
    });

    it('colapsa y expande el contenido con <Activity> preservando los valores editados y aria-expanded', async () => {
        const user = userEvent.setup();
        const { container } = render(<FinancialInputsPanel onApplyParams={vi.fn()} />);

        const shippingPrepaidInput = await waitFor(() => {
            const el = container.querySelector('input[name="shippingCostPrepaid"]');
            expect(el).toBeInTheDocument();
            return el;
        });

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

    it('inicia colapsado cuando defaultOpen={false} y se expande al pulsar Configurar', async () => {
        const user = userEvent.setup();
        const { container } = render(<FinancialInputsPanel defaultOpen={false} onApplyParams={vi.fn()} />);

        const toggleBtn = screen.getByRole('button', { name: /Configurar/i });
        expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

        await user.click(toggleBtn);
        expect(screen.getByRole('button', { name: /Ocultar/i })).toHaveAttribute('aria-expanded', 'true');

        await waitFor(() => {
            expect(container.querySelector('input[name="shippingCostPrepaid"]')).toBeVisible();
        });
    });

    it('edita y envía cada uno de los 9 parámetros con precisión decimal y porcentual sin ruido de punto flotante', async () => {
        const user = userEvent.setup();
        const handleApply = vi.fn();

        const { container } = render(<FinancialInputsPanel onApplyParams={handleApply} />);

        await waitFor(() => {
            expect(container.querySelector('input[name="shippingCostPrepaid"]')).toBeInTheDocument();
        });

        const fieldCases = [
            { name: 'shippingCostPrepaid', uiValue: '12.5', expectedValue: 12.5 },
            { name: 'cpaPrepaid', uiValue: '9100', expectedValue: 9100 },
            { name: 'desiredProfitPrepaid', uiValue: '11500.75', expectedValue: 11500.75 },
            { name: 'commissionPctPrepaid', uiValue: '1.1', expectedValue: 0.011 },
            { name: 'shippingCostCod', uiValue: '8500', expectedValue: 8500 },
            { name: 'cpaCod', uiValue: '4250.5', expectedValue: 4250.5 },
            { name: 'desiredProfitCod', uiValue: '13200', expectedValue: 13200 },
            { name: 'deliveryRatePctCod', uiValue: '82.5', expectedValue: 0.825 },
            { name: 'failedShippingCostCod', uiValue: '7900', expectedValue: 7900 }
        ];

        const expectedBasePayload = {
            shippingCostPrepaid: 5000,
            cpaPrepaid: 8000,
            desiredProfitPrepaid: 8000,
            commissionPctPrepaid: 0.06,
            shippingCostCod: 8000,
            cpaCod: 4000,
            desiredProfitCod: 8000,
            deliveryRatePctCod: 0.7,
            failedShippingCostCod: 8000
        };

        for (let index = 0; index < fieldCases.length; index += 1) {
            const { name, uiValue, expectedValue } = fieldCases[index];
            const input = container.querySelector(`input[name="${name}"]`);
            await user.clear(input);
            await user.type(input, uiValue);

            await user.click(screen.getByRole('button', { name: /Recalcular Precios/i }));

            await waitFor(() => {
                expect(handleApply).toHaveBeenCalledTimes(index + 1);
            });

            expectedBasePayload[name] = expectedValue;
            expect(handleApply).toHaveBeenLastCalledWith(expectedBasePayload);
        }
    });
});

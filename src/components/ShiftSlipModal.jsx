import React, { useState } from 'react';
import { Printer, X, Copy, Check, Image as ImageIcon, Download, Share2 } from 'lucide-react';
import { toEthiopianDateString } from '../utils/ethiopianDate';

export function formatSettlementSlipText(slip) {
  if (!slip) return '';
  const ethDate = toEthiopianDateString(`${slip.date}T12:00:00`);
  const boxes = slip.assignedBoxes || slip.targetFoodSold || 0;
  return [
    'MARAKI JUICE & SALAD',
    'DAILY SHIFT SETTLEMENT SLIP',
    `${ethDate} (${slip.date})`,
    `Shift: ${slip.shift === 'Day' ? 'Day Shift' : 'Night Shift'}`,
    '------------------------',
    `Juice Sales (${slip.juiceSold || 0} cups): ${(slip.grossJuiceRevenue || 0).toLocaleString()} ETB`,
    `  - BEU Delivery (${slip.beuDeliveryCups || 0}): -${(slip.beuDeliveryDeduction || 0).toLocaleString()} ETB`,
    `Food Sales (${boxes} boxes): ${(slip.totalFoodRevenue || 0).toLocaleString()} ETB`,
    `Total Gross Sales: ${(slip.totalGrossSales || 0).toLocaleString()} ETB`,
    '------------------------',
    `- Uncollected Pending: -${(slip.deductedPendingDebt || 0).toLocaleString()} ETB`,
    `+ Recovered Debts: +${(slip.recoveredCashAdded || 0).toLocaleString()} ETB`,
    `- Operating Expenses: -${(slip.totalDailyExpenses || 0).toLocaleString()} ETB`,
    `- Bank & Telebirr: -${(slip.totalBankTransfers || 0).toLocaleString()} ETB`,
    '------------------------',
    `Physical Cash in Drawer: ${(slip.physicalCashInDrawer || 0).toLocaleString()} ETB`,
    slip.chefAudit?.hasMismatch ? 'NOTE: Chef Sent vs Income Sheet Mismatch Flagged' : 'Chef vs Income Sheet: Matched'
  ].join('\n');
}

function downloadSettlementSlipPng(slip) {
  if (!slip) return;
  const width = 520;
  const height = 700;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  ctx.fillStyle = '#09090B';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MARAKI JUICE & SALAD', width / 2, 56);

  ctx.fillStyle = '#52525B';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('DAILY SHIFT SETTLEMENT SLIP', width / 2, 78);

  ctx.fillStyle = '#71717A';
  ctx.font = '12px sans-serif';
  const ethDate = toEthiopianDateString(`${slip.date}T12:00:00`);
  ctx.fillText(`${ethDate} (${slip.date})`, width / 2, 100);

  ctx.strokeStyle = '#E4E4E7';
  ctx.beginPath();
  ctx.moveTo(36, 118);
  ctx.lineTo(width - 36, 118);
  ctx.stroke();

  const boxes = slip.assignedBoxes || slip.targetFoodSold || 0;
  const rows = [
    { label: 'Shift:', val: slip.shift === 'Day' ? 'Day Shift' : 'Night Shift', color: '#09090B', bold: true },
    { label: `Juice Sales (${slip.juiceSold || 0} cups):`, val: `${(slip.grossJuiceRevenue || 0).toLocaleString()} ETB`, color: '#09090B' },
    { label: `  - BEU Delivery (${slip.beuDeliveryCups || 0}):`, val: `-${(slip.beuDeliveryDeduction || 0).toLocaleString()} ETB`, color: '#71717A' },
    { label: `Food Sales (${boxes} boxes):`, val: `${(slip.totalFoodRevenue || 0).toLocaleString()} ETB`, color: '#09090B' },
    { label: 'Total Gross Sales:', val: `${(slip.totalGrossSales || 0).toLocaleString()} ETB`, color: '#09090B', bold: true, topLine: true },
    { label: '- Uncollected Pending:', val: `-${(slip.deductedPendingDebt || 0).toLocaleString()} ETB`, color: '#DC2626' },
    { label: '+ Recovered Debts:', val: `+${(slip.recoveredCashAdded || 0).toLocaleString()} ETB`, color: '#15803D' },
    { label: '- Operating Expenses:', val: `-${(slip.totalDailyExpenses || 0).toLocaleString()} ETB`, color: '#DC2626' },
    { label: '- Bank & Telebirr:', val: `-${(slip.totalBankTransfers || 0).toLocaleString()} ETB`, color: '#52525B' }
  ];

  let y = 150;
  rows.forEach(r => {
    if (r.topLine) {
      ctx.strokeStyle = '#E4E4E7';
      ctx.beginPath();
      ctx.moveTo(36, y - 16);
      ctx.lineTo(width - 36, y - 16);
      ctx.stroke();
    }
    ctx.fillStyle = r.color;
    ctx.font = r.bold ? 'bold 14px monospace' : '13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(r.label, 38, y);
    ctx.textAlign = 'right';
    ctx.fillText(r.val, width - 38, y);
    y += 38;
  });

  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = '#D4D4D8';
  ctx.beginPath();
  ctx.moveTo(36, y + 4);
  ctx.lineTo(width - 36, y + 4);
  ctx.stroke();
  ctx.restore();

  y += 38;
  ctx.fillStyle = '#09090B';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Physical Cash in Drawer:', 38, y);
  ctx.font = 'bold 19px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${(slip.physicalCashInDrawer || 0).toLocaleString()} ETB`, width - 38, y);

  ctx.strokeStyle = '#E4E4E7';
  ctx.beginPath();
  ctx.moveTo(36, height - 105);
  ctx.lineTo(width - 36, height - 105);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = '#A1A1AA';
  ctx.beginPath();
  ctx.moveTo(56, height - 60);
  ctx.lineTo(220, height - 60);
  ctx.moveTo(300, height - 60);
  ctx.lineTo(width - 56, height - 60);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#71717A';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Cashier', 138, height - 40);
  ctx.fillText('Manager', width - 138, height - 40);

  const link = document.createElement('a');
  link.download = `maraki_shift_slip_${slip.date}_${slip.shift}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function ShiftSlipModal({ slip, onClose, isPostSave = false }) {
  const [copied, setCopied] = useState(false);
  const [savedPng, setSavedPng] = useState(false);

  if (!slip) return null;

  const boxes = slip.assignedBoxes || slip.targetFoodSold || 0;

  const handleCopyText = () => {
    const text = formatSettlementSlipText(slip);
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  const handleSavePng = () => {
    downloadSettlementSlipPng(slip);
    setSavedPng(true);
    setTimeout(() => setSavedPng(false), 2500);
  };

  const handleDownloadCsv = () => {
    const headers = 'Date,Shift,Juice Sold,BEU Cups,Food Boxes,Gross Sales,Pending New,Recovered,Expenses,Bank Transfers,Physical Cash\n';
    const row = `${slip.date},${slip.shift},${slip.juiceSold || 0},${slip.beuDeliveryCups || 0},${boxes},${slip.totalGrossSales || 0},${slip.deductedPendingDebt || 0},${slip.recoveredCashAdded || 0},${slip.totalDailyExpenses || 0},${slip.totalBankTransfers || 0},${slip.physicalCashInDrawer || 0}\n`;
    const blob = new Blob([headers + row], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maraki_shift_slip_${slip.date}_${slip.shift}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const text = formatSettlementSlipText(slip);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Maraki Settlement - ${slip.date} (${slip.shift})`,
          text
        });
      } catch {}
    } else {
      handleCopyText();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/30 flex items-center justify-center p-4">
      <div className="bg-white text-zinc-950 border border-zinc-200 rounded-lg p-5 max-w-sm w-full space-y-4 max-h-[92vh] overflow-y-auto text-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
          <span className="font-semibold text-zinc-950 text-xs">Shift Settlement Slip (80mm)</span>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-950 p-1 rounded-md border border-zinc-200"
            title="Close"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="border border-zinc-200 p-4 rounded-md space-y-2 bg-neutral-50 font-mono text-[11px] leading-relaxed tabular-nums">
          <div className="text-center space-y-0.5 border-b border-zinc-200 pb-2">
            <h3 className="font-semibold text-sm tracking-tight text-zinc-950">MARAKI JUICE &amp; SALAD</h3>
            <p className="text-[10px] text-zinc-500 font-medium">DAILY SHIFT SETTLEMENT SLIP</p>
            <p className="text-[10px] text-zinc-500">{toEthiopianDateString(`${slip.date}T12:00:00`)} ({slip.date})</p>
          </div>

          <div className="flex justify-between">
            <span className="text-zinc-600">Shift:</span>
            <strong className="text-zinc-950">{slip.shift === 'Day' ? 'Day Shift' : 'Night Shift'}</strong>
          </div>

          <div className="flex justify-between border-t border-zinc-200 pt-1.5">
            <span>Juice Sales ({slip.juiceSold || 0} cups)</span>
            <span>{(slip.grossJuiceRevenue || 0).toLocaleString()} ETB</span>
          </div>
          <div className="flex justify-between text-[10px] text-zinc-500 pl-2">
            <span>- BEU Delivery ({slip.beuDeliveryCups || 0})</span>
            <span>-{(slip.beuDeliveryDeduction || 0).toLocaleString()} ETB</span>
          </div>

          <div className="flex justify-between border-t border-zinc-200 pt-1.5">
            <span>Food Sales ({boxes} boxes)</span>
            <span>{(slip.totalFoodRevenue || 0).toLocaleString()} ETB</span>
          </div>

          <div className="flex justify-between border-t border-zinc-200 pt-1.5 font-semibold text-zinc-950">
            <span>Total Gross Sales</span>
            <span>{(slip.totalGrossSales || 0).toLocaleString()} ETB</span>
          </div>

          <div className="flex justify-between text-[#DC2626]">
            <span>- Uncollected Pending</span>
            <span>-{(slip.deductedPendingDebt || 0).toLocaleString()} ETB</span>
          </div>
          <div className="flex justify-between text-[#15803D]">
            <span>+ Recovered Debts</span>
            <span>+{(slip.recoveredCashAdded || 0).toLocaleString()} ETB</span>
          </div>
          <div className="flex justify-between text-[#DC2626]">
            <span>- Operating Expenses</span>
            <span>-{(slip.totalDailyExpenses || 0).toLocaleString()} ETB</span>
          </div>
          <div className="flex justify-between text-zinc-600">
            <span>- Bank &amp; Telebirr</span>
            <span>-{(slip.totalBankTransfers || 0).toLocaleString()} ETB</span>
          </div>

          <div className="border-t border-dashed border-zinc-300 pt-2 flex justify-between font-semibold text-xs text-zinc-950">
            <span>Physical Cash in Drawer</span>
            <span>{(slip.physicalCashInDrawer || 0).toLocaleString()} ETB</span>
          </div>

          {slip.chefAudit?.hasMismatch && (
            <div className="mt-2 p-2 rounded bg-[#FEF2F2] text-[#DC2626] border border-red-200 text-[10px] font-medium text-center">
              Chef Sent vs Income Sheet Mismatch Flagged
            </div>
          )}

          <div className="pt-5 grid grid-cols-2 gap-4 text-center text-[10px] text-zinc-500 border-t border-zinc-200">
            <div>
              <div className="border-b border-dashed border-zinc-300 mb-1 h-6" />
              <span>Cashier</span>
            </div>
            <div>
              <div className="border-b border-dashed border-zinc-300 mb-1 h-6" />
              <span>Manager</span>
            </div>
          </div>
        </div>

        <div className="space-y-2 no-print">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="h-8 px-3 bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 rounded-md font-medium text-xs flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5" strokeWidth={1.5} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>

            <button
              type="button"
              onClick={handleSavePng}
              className="h-8 px-3 bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 rounded-md font-medium text-xs flex items-center justify-center gap-1.5"
            >
              {savedPng ? <Check className="w-3.5 h-3.5" strokeWidth={1.5} /> : <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.5} />}
              <span>{savedPng ? 'Saved PNG' : 'Save Image'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="h-8 px-3 bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 rounded-md font-medium text-xs flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Save CSV</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="h-8 px-3 bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 rounded-md font-medium text-xs flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Share</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 bg-white hover:bg-zinc-100 text-zinc-950 border border-zinc-200 rounded-md font-medium text-xs"
            >
              {isPostSave ? 'Done & Next Shift' : 'Close'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 bg-zinc-950 hover:bg-zinc-800 text-white rounded-md font-medium text-xs flex items-center justify-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Print (80mm)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

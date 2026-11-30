import React, { useState } from 'react';
import { X, Trash2, Plus, ArrowUp } from 'lucide-react';
import { saveQuickItems, type QuickItem } from '../api';

interface Props {
  items: QuickItem[];
  onClose: () => void;
  onSaved: (items: QuickItem[]) => void;
}

// نافذة بسيطة لتعديل زراير الأصناف السريعة (بتتحفظ للمحل كله على السيرفر)
export const QuickItemsEditor: React.FC<Props> = ({ items, onClose, onSaved }) => {
  const [list, setList] = useState<QuickItem[]>(items.map((i) => ({ ...i })));
  const [name, setName] = useState('');
  const [karat, setKarat] = useState(21);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addItem = () => {
    const base = name.trim();
    if (!base) {
      setError('اكتب اسم الصنف (مثال: غويشة)');
      return;
    }
    setError(null);
    const hasKarat = /\b(24|21|18|14)\b/.test(base);
    setList([
      ...list,
      {
        label: hasKarat ? base : `${base} ${karat}`,
        item_name: hasKarat ? base : `${base} عيار ${karat}`,
        karat,
      },
    ]);
    setName('');
  };

  const moveUp = (idx: number) => {
    if (idx === 0) return;
    const next = [...list];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    setList(next);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const res = await saveQuickItems(list);
    setSaving(false);
    if (!res.ok || !res.items) {
      setError(res.error || 'تعذر الحفظ');
      return;
    }
    onSaved(res.items);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" dir="rtl">
      <div className="bg-slate-900 border border-amber-900/40 rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100">زراير الأصناف السريعة</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 cursor-pointer" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-400">
          الزرار بيكتب اسم الصنف والعيار في الفاتورة بضغطة. التعديل بيتحفظ للمحل كله وبيظهر على كل الأجهزة.
        </p>

        <div className="space-y-2">
          {list.length === 0 && <p className="text-xs text-slate-500 text-center py-3">مفيش زراير. ضيف من تحت.</p>}
          {list.map((it, idx) => (
            <div key={`${it.label}-${idx}`} className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
              <span className="flex-1 text-sm text-slate-100 font-bold">{it.label}</span>
              <span className="text-[11px] text-amber-300 font-mono">عيار {it.karat}</span>
              <button onClick={() => moveUp(idx)} disabled={idx === 0} className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer" aria-label="لفوق">
                <ArrowUp className="w-4 h-4" />
              </button>
              <button onClick={() => setList(list.filter((_, i) => i !== idx))} className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer" aria-label="حذف">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2">
          <p className="text-xs text-slate-300 font-bold">زرار جديد</p>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addItem(); }}
              placeholder="اسم الصنف (مثال: غويشة)"
              className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
            />
            <select
              value={karat}
              onChange={(e) => setKarat(Number(e.target.value))}
              className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-sm text-amber-300"
            >
              {[24, 21, 18, 14].map((k) => <option key={k} value={k}>عيار {k}</option>)}
            </select>
            <button onClick={addItem} className="bg-slate-800 hover:bg-slate-700 text-amber-300 px-3 rounded-xl cursor-pointer" aria-label="إضافة">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && <p className="text-xs text-rose-300">⚠️ {error}</p>}

        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-xl text-sm cursor-pointer disabled:opacity-60"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ الزراير'}
          </button>
          <button onClick={onClose} className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 rounded-xl text-sm cursor-pointer">
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
};

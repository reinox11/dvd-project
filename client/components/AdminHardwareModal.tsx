'use client';
import React, { useState, useEffect } from 'react';

// 📋 ИНТЕРФЕЙС ЗА ТЕХНИКАТА
interface Hardware {
    id: number;
    title: string;
    description?: string;
    price: string;
    category: string;
    image_url?: string;
    stock: number;
}

interface Props {
    item: Hardware;
    onClose: () => void;
    onUpdate: () => void;
}

export default function AdminHardwareModal({ item, onClose, onUpdate }: Props) {
    // 🔒 Спираме скрола на заден план, за да не се мърда страницата под модала
    useEffect(() => {
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = 'unset'; };
    }, []);

    // 1️⃣ ИНИЦИАЛИЗИРАНЕ НА ДАННИТЕ
    const [formData, setFormData] = useState({
        title: item.title,
        description: item.description || '',
        price: item.price,
        stock: item.stock || 0,
        category: item.category || 'Audio',
    });

    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);

    const isAddingNew = item.id === 0;

    // 🗑️ ФУНКЦИЯ ЗА ИЗТРИВАНЕ (ADMIN REMOVE)
    const handleDelete = async () => {
        if (!confirm(`ПРЕДУПРЕЖДЕНИЕ: Изтриване на "${item.title}"?`)) return;

        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/hardware/${item.id}`, {
                method: 'DELETE',
            });

            if (res.ok) {
                onUpdate(); // Обновява списъка в магазина
                onClose();  // Затваря прозореца
            }
        } catch (err) {
            console.error("Грешка при триене:", err);
        } finally {
            setLoading(false);
        }
    };

    // 💾 ФУНКЦИЯ ЗА ЗАПИС (SAVE)
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        const data = new FormData();
        data.append('title', formData.title);
        data.append('description', formData.description);
        data.append('price', formData.price);
        data.append('stock', String(formData.stock));
        data.append('category', formData.category);

        // 🔥 ФИКС ЗА СНИМКАТА: Ако няма нов файл, пращаме старата стойност
        if (file) {
            data.append('image', file);
        } else if (item.image_url) {
            data.append('image_url', item.image_url);
        }

        try {
            const url = isAddingNew ? `${process.env.NEXT_PUBLIC_API_URL}/hardware` : `${process.env.NEXT_PUBLIC_API_URL}/hardware/${item.id}`;
            const res = await fetch(url, {
                method: isAddingNew ? 'POST' : 'PUT',
                body: data
            });

            if (res.ok) {
                onUpdate();
                onClose();
            }
        } catch (err) {
            console.error("Грешка при запис:", err);
        } finally {
            setLoading(false);
        }
    };

    return (
        // 📱 Контейнерът е фиксиран и заема целия екран
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4">

            {/* 📦 Самият модал - на мобилен е по-тесен и със заоблени ъгли */}
            <div className="bg-[#0a0a0a] border border-blue-600/30 w-full max-w-lg p-6 sm:p-10 relative max-h-[90vh] overflow-y-auto rounded-lg shadow-2xl">

                {/* Хикс за затваряне */}
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-white text-2xl">✕</button>

                <h2 className="text-2xl sm:text-3xl font-black uppercase italic text-blue-600 mb-6 tracking-tighter">
                    {isAddingNew ? 'ADD HARDWARE' : 'EDIT HARDWARE'}
                </h2>

                <form onSubmit={handleSubmit} className="space-y-6">

                    {/* ИМЕ */}
                    <div>
                        <label className="text-[9px] uppercase font-black text-gray-500 mb-1 block">Product Title</label>
                        <input type="text" required value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} className="w-full bg-white/5 border border-white/10 p-3 text-white outline-none focus:border-blue-600 font-bold" />
                    </div>

                    {/* ЦЕНА И НАЛИЧНОСТ - На мобилен стават едно под друго */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-[9px] uppercase font-black text-gray-500 mb-1 block">Price (EUR)</label>
                            <input type="number" step="0.01" required value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} className="w-full bg-white/5 border border-white/10 p-3 text-white font-black text-lg" />
                        </div>
                        <div>
                            <label className="text-[9px] uppercase font-black text-blue-500 mb-1 block">Stock Qty</label>
                            <input type="number" required value={formData.stock} onChange={e => setFormData({ ...formData, stock: parseInt(e.target.value) || 0 })} className="w-full bg-blue-600/10 border border-blue-600/20 p-3 text-white font-black text-lg" />
                        </div>
                    </div>

                    {/* КАТЕГОРИЯ */}
                    <div>
                        <label className="text-[9px] uppercase font-black text-gray-500 mb-1 block">Category</label>
                        <select value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })} className="w-full bg-white/5 border border-white/10 p-3 text-white font-bold uppercase text-xs outline-none">
                            <option value="Audio" className="bg-black">Audio & Sound</option>
                            <option value="Video" className="bg-black">Video & Vision</option>
                            <option value="Players" className="bg-black">Players & Consoles</option>
                            <option value="Accessories" className="bg-black">Accessories</option>
                        </select>
                    </div>

                    {/* ОПИСАНИЕ */}
                    <div>
                        <label className="text-[9px] uppercase font-black text-gray-500 mb-1 block">Description</label>
                        <textarea rows={3} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} className="w-full bg-white/5 border border-white/10 p-3 text-sm text-gray-400 outline-none resize-none" />
                    </div>

                    {/* СНИМКА И ПРЕВЮ */}
                    <div className="border border-dashed border-white/10 p-4 rounded text-center bg-white/[0.01]">
                        {!isAddingNew && item.image_url && !file && (
                            <img src={`${process.env.NEXT_PUBLIC_API_URL}/uploads/${item.image_url}`} className="w-16 h-16 object-contain mx-auto mb-3 opacity-50" alt="Current" />
                        )}
                        <input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] || null)} className="text-[10px] text-gray-500" />
                    </div>

                    {/* 🛠️ БУТОНИ - ПОДРЕДЕНИ ЗА ТЕЛЕФОН */}
                    <div className="flex flex-col sm:flex-row gap-3 pt-4">
                        <button
                            type="submit"
                            disabled={loading}
                            className="flex-1 bg-blue-600 hover:bg-white hover:text-black text-white py-4 font-black uppercase text-[10px] tracking-widest transition-all"
                        >
                            {loading ? 'WAIT...' : 'SAVE PRODUCT'}
                        </button>

                        {/* БУТОН ЗА ТРИЕНЕ (МАХАНЕ) */}
                        {!isAddingNew && (
                            <button
                                type="button"
                                onClick={handleDelete}
                                className="bg-red-600/10 text-red-500 border border-red-600/20 py-4 px-6 hover:bg-red-600 hover:text-white transition-all flex items-center justify-center"
                            >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                <span className="sm:hidden ml-2 font-black uppercase text-[10px]">Delete</span>
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
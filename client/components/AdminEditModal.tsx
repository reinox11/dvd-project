'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

// 1. ИНТЕРФЕЙС ЗА ФИЛМА
interface Movie {
    id: number;
    title: string;
    description?: string;
    price_buy: string;
    price_rent: string;
    category: string | string[];
    image_url?: string;
    is_new?: boolean;
    stock_dvd: number;
    stock_vhs: number;
    trailer_url?: string;
}

interface Props {
    movie: Movie;
    onClose: () => void;
    onUpdate: () => void;
}

const ALL_GENRES = ["ACTION", "COMEDY", "DRAMA", "HORROR", "SCI-FI", "ANIMATION", "THRILLER", "ROMANCE", "MYSTERY"];

export default function AdminEditModal({ movie, onClose, onUpdate }: Props) {
    const router = useRouter();

    useEffect(() => {
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = 'unset'; };
    }, []);

    // 2. ИНИЦИАЛИЗИРАНЕ НА СТЕЙТА
    const [formData, setFormData] = useState({
        title: movie.title || '',
        description: movie.description || '',
        price_buy: movie.price_buy || '0',
        price_rent: movie.price_rent || '0',
        stock_dvd: movie.stock_dvd !== undefined ? movie.stock_dvd : 10,
        stock_vhs: movie.stock_vhs !== undefined ? movie.stock_vhs : 5,
        trailer_url: movie.trailer_url || '',
        category: Array.isArray(movie.category) 
            ? movie.category 
            : (movie.category ? movie.category.split(',').map(c => c.trim()) : []),
        is_new: movie.is_new || false,
    });

    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);

    const isAddingNew = movie.id === 0;

    const handleGenreToggle = (genre: string) => {
        setFormData(prev => {
            const currentGenres = [...prev.category];
            const index = currentGenres.indexOf(genre);
            if (index > -1) { currentGenres.splice(index, 1); }
            else { currentGenres.push(genre); }
            return { ...prev, category: currentGenres };
        });
    };

    // ФУНКЦИЯ ЗА ИЗТРИВАНЕ
    const handleDelete = async () => {
        if (!confirm(`Сигурни ли сте, че искате да изтриете "${movie.title}" завинаги?`)) return;

        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${movie.id}`, {
                method: 'DELETE',
            });

            if (res.ok) {
                onUpdate();
                router.refresh();
                onClose();
            } else {
                alert('Грешка при опит за изтриване.');
            }
        } catch (err) {
            console.error(err);
            alert('Грешка при връзката със сървъра.');
        } finally {
            setLoading(false);
        }
    };

    // ФУНКЦИЯ ЗА ЗАПИС (POST ИЛИ PUT)
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);

        const data = new FormData();
        data.append('title', formData.title);
        data.append('description', formData.description);
        data.append('price_buy', formData.price_buy.toString());
        data.append('price_rent', formData.price_rent.toString());
        data.append('stock_dvd', formData.stock_dvd.toString());
        data.append('stock_vhs', formData.stock_vhs.toString());
        data.append('trailer_url', formData.trailer_url);
        data.append('is_new', String(formData.is_new));
        data.append('category', formData.category.join(','));

        if (file) {
            data.append('image', file);
        } else if (movie.image_url) {
            data.append('image_url', movie.image_url);
        }

        try {
            const url = isAddingNew 
                ? `${process.env.NEXT_PUBLIC_API_URL}/products` 
                : `${process.env.NEXT_PUBLIC_API_URL}/products/${movie.id}`;
            
            const res = await fetch(url, {
                method: isAddingNew ? 'POST' : 'PUT',
                body: data
            });

            if (res.ok) {
                onUpdate();
                router.refresh();
                onClose();
            } else {
                const errorData = await res.json();
                alert(`Грешка: ${errorData.error || 'Проблем при запис'}`);
            }
        } catch (err) {
            console.error(err);
            alert('Грешка при връзката: Провери дали бекендът ти е пуснат!');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 transition-all">
            <div className="bg-[#080808] border border-blue-600/30 w-full max-w-2xl p-8 md:p-10 shadow-[0_0_100px_rgba(37,99,235,0.15)] relative flex flex-col max-h-[90vh] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                
                {/* Бутон за затваряне */}
                <button onClick={onClose} className="absolute top-6 right-6 text-gray-500 hover:text-red-500 transition-colors text-2xl font-black">✕</button>

                <h2 className="text-3xl font-black uppercase italic text-blue-500 mb-8 tracking-tighter">
                    {isAddingNew ? 'ADD MOVIE' : 'EDIT MOVIE'}
                </h2>

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* ТИТЛА */}
                    <div>
                        <label className="text-[10px] uppercase font-black text-gray-500 mb-2 block tracking-[0.2em]">Title</label>
                        <input type="text" required value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} className="w-full bg-[#111] border border-white/10 p-4 text-white focus:border-blue-600 outline-none transition-all font-bold italic" />
                    </div>

                    {/* ТРЕЙЛЪР */}
                    <div>
                        <label className="text-[10px] uppercase font-black text-gray-500 mb-2 block tracking-[0.2em]">Trailer URL (YouTube)</label>
                        <input type="text" value={formData.trailer_url} onChange={e => setFormData({ ...formData, trailer_url: e.target.value })} placeholder="https://youtube.com/watch?v=..." className="w-full bg-[#111] border border-white/10 p-4 text-white focus:border-blue-600 outline-none transition-all text-xs" />
                    </div>

                    {/* ЖАНРОВЕ */}
                    <div>
                        <label className="text-[10px] uppercase font-black text-gray-500 mb-4 block tracking-[0.2em]">Select Genres</label>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-5 bg-[#111] border border-white/5 rounded-sm">
                            {ALL_GENRES.map(genre => (
                                <label key={genre} className="flex items-center gap-3 cursor-pointer group">
                                    <input type="checkbox" checked={formData.category.includes(genre)} onChange={() => handleGenreToggle(genre)} className="w-4 h-4 accent-blue-600 rounded-sm" />
                                    <span className={`text-[10px] font-black tracking-widest transition ${formData.category.includes(genre) ? 'text-blue-500' : 'text-gray-500 group-hover:text-white'}`}>{genre}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* НОВО ИЗДАНИЕ ЧЕКБОКС */}
                    <div className="flex items-center gap-4 p-5 bg-blue-900/10 border border-blue-500/20 rounded-sm cursor-pointer hover:bg-blue-900/20 transition" onClick={() => setFormData({ ...formData, is_new: !formData.is_new })}>
                        <input type="checkbox" checked={formData.is_new} readOnly className="w-5 h-5 accent-blue-600" />
                        <label className="text-[11px] font-black uppercase tracking-[0.1em] cursor-pointer text-blue-400">Mark as &quot;NEW RELEASE&quot;</label>
                    </div>

                    {/* ЦЕНИ И НАЛИЧНОСТИ */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <label className="text-[10px] uppercase font-black text-gray-500 mb-2 block">Buy Price (€)</label>
                            <input type="number" step="0.01" required value={formData.price_buy} onChange={e => setFormData({ ...formData, price_buy: e.target.value })} className="w-full bg-[#111] border border-white/10 p-4 text-white outline-none font-black text-xl text-center" />
                        </div>
                        <div>
                            <label className="text-[10px] uppercase font-black text-gray-500 mb-2 block">Rent Price (€)</label>
                            <input type="number" step="0.01" required value={formData.price_rent} onChange={e => setFormData({ ...formData, price_rent: e.target.value })} className="w-full bg-[#111] border border-white/10 p-4 text-white outline-none font-black text-xl text-center" />
                        </div>
                        <div>
                            <label className="text-[10px] uppercase font-black text-blue-500 mb-2 block">DVD Stock</label>
                            <input type="number" min="0" required value={formData.stock_dvd} onChange={e => setFormData({ ...formData, stock_dvd: parseInt(e.target.value) || 0 })} className="w-full bg-blue-900/20 border border-blue-600/30 p-4 text-blue-400 outline-none font-black text-xl text-center" />
                        </div>
                        <div>
                            <label className="text-[10px] uppercase font-black text-red-500 mb-2 block">VHS Stock</label>
                            <input type="number" min="0" required value={formData.stock_vhs} onChange={e => setFormData({ ...formData, stock_vhs: parseInt(e.target.value) || 0 })} className="w-full bg-red-900/20 border border-red-600/30 p-4 text-red-400 outline-none font-black text-xl text-center" />
                        </div>
                    </div>

                    {/* СИНОПСИС / ОПИСАНИЕ */}
                    <div>
                        <label className="text-[10px] uppercase font-black text-gray-500 mb-2 block">Synopsis</label>
                        <textarea rows={4} required value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} className="w-full bg-[#111] border border-white/10 p-4 text-sm text-gray-300 outline-none resize-none leading-relaxed" />
                    </div>

                    {/* СНИМКА И ПРЕВЮ */}
                    <div className="flex flex-col md:flex-row items-center gap-6 border border-dashed border-white/20 p-6 rounded-sm bg-[#111]">
                        {!isAddingNew && movie.image_url && !file && (
                            <div className="flex-shrink-0 flex flex-col items-center">
                                <p className="text-[8px] text-gray-500 uppercase font-black mb-2">Текуща обложка</p>
                                <img
                                    src={`${process.env.NEXT_PUBLIC_API_URL}/uploads/${movie.image_url}`}
                                    className="w-20 h-28 object-cover border border-white/10 rounded-sm shadow-xl"
                                    alt="Current Cover"
                                />
                            </div>
                        )}
                        <div className="flex-1 w-full flex flex-col items-center justify-center">
                            <label className="text-[10px] uppercase font-black text-gray-400 block mb-3 text-center">Update Cover Art</label>
                            <input 
                                type="file" 
                                accept="image/*" 
                                onChange={e => setFile(e.target.files?.[0] || null)} 
                                className="w-full text-xs text-gray-500 file:bg-blue-600 file:text-white file:border-0 file:px-4 file:py-2 file:rounded-sm file:font-black file:uppercase file:cursor-pointer hover:file:bg-blue-500 transition-colors" 
                            />
                        </div>
                    </div>

                    {/* БУТОНИ */}
                    <div className="flex gap-4 pt-4">
                        <button
                            type="submit"
                            disabled={loading}
                            className="flex-1 bg-blue-600 hover:bg-white hover:text-black text-white py-5 font-black uppercase tracking-[0.2em] text-xs transition-all shadow-[0_0_30px_rgba(37,99,235,0.3)] active:scale-[0.98] disabled:opacity-50"
                        >
                            {loading ? 'PROCESSING...' : 'SAVE CHANGES'}
                        </button>

                        {!isAddingNew && (
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={loading}
                                className="px-6 bg-transparent border border-red-600/30 text-red-500 hover:bg-red-600 hover:text-white transition-all shadow-lg flex items-center justify-center group disabled:opacity-50"
                                title="Изтрий филма"
                            >
                                <svg className="w-5 h-5 transition-transform group-hover:scale-110" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
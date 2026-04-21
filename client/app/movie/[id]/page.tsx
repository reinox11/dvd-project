'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

// 📋 ИНТЕРФЕЙСИ - Дефинират структурата на данните за ревюта и филми
interface Review {
    id: number;
    user_name: string;
    rating: number;
    comment: string;
    created_at: string;
}

interface Movie {
    id: number;
    title: string;
    description: string;
    price_buy: string;
    price_rent: string;
    category: string;
    image_url?: string;
    stock: number;
    stock_dvd?: number;
    stock_vhs?: number;
    trailer_url?: string;
}

export default function MovieDetailsPage() {
    // --- Hooks за навигация и параметри ---
    const { id } = useParams(); // Взима ID на филма от URL адреса
    const router = useRouter();

    // --- State мениджмънт за данните ---
    const [movie, setMovie] = useState<Movie | null>(null); // Информация за филма
    const [loading, setLoading] = useState(true); // Статус на зареждане
    const [reviews, setReviews] = useState<Review[]>([]); // Списък с потребителски ревюта

    // --- State за формата за ревю ---
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState("");

    // --- UI State ---
    const [viewMode, setViewMode] = useState<'cover' | 'disc' | 'cassette'>('cover'); // Управлява 3D визуализацията (Обложка/Диск/Касета)
    const [showTrailer, setShowTrailer] = useState(false); // Показване/скриване на трейлъра

    // Извличане на потребител от localStorage за проверка на сесия/права
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('user') || 'null') : null;

    // State за изскачащи известия (Toast)
    const [toast, setToast] = useState<{ message: string, visible: boolean, type?: 'success' | 'error' }>({
        message: '', visible: false, type: 'success'
    });

    // Функция за показване на Toast известия
    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, visible: true, type });
        setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3000);
    };

    // --- Функция за извличане на данни от API (Филм + Ревюта) ---
    const fetchData = async () => {
        try {
            const [movieRes, reviewsRes] = await Promise.all([
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${id}`, { cache: 'no-store' }),
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/reviews/${id}`, { cache: 'no-store' })
            ]);

            if (movieRes.ok) setMovie(await movieRes.json());
            if (reviewsRes.ok) setReviews(await reviewsRes.json());
        } catch (err) {
            console.error("Грешка при зареждане:", err);
        } finally {
            setLoading(false);
        }
    };

    // Стартиране на зареждането при монтиране на компонента
    useEffect(() => {
        if (id) fetchData();
    }, [id]);

    // Функция за генериране на URL за вграждане на YouTube видео от обикновен линк
    const getYoutubeEmbedUrl = (url: string) => {
        if (!url) return "";
        let videoId = "";
        if (url.includes("v=")) videoId = url.split("v=")[1].split("&")[0];
        else if (url.includes("youtu.be/")) videoId = url.split("youtu.be/")[1].split("?")[0];
        return `https://www.youtube.com/embed/${videoId}?autoplay=1`;
    };

    // --- Логика: Изпращане на ново ревю ---
    const submitReview = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) {
            showToast("Моля, влезте в профила си, за да оставите отзив!", 'error');
            return;
        }

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/reviews`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    product_id: id,
                    user_email: user.email,
                    user_name: user.name,
                    rating,
                    comment
                })
            });

            if (res.ok) {
                showToast("Благодарим за вашата оценка!", 'success');
                setComment("");
                fetchData(); // Опресняване на списъка с ревюта
            } else {
                showToast("Възникна грешка при изпращането.", 'error');
            }
        } catch (err) {
            console.error(err);
            showToast("Възникна грешка при изпращането.", 'error');
        }
    };

    // --- Логика: Добавяне в количка (с калкулация на цена според формата) ---
    const handleAddToCart = (type: 'buy' | 'rent', format: 'DVD' | 'VHS' = 'DVD') => {
        if (!movie) return;

        let finalPrice = type === 'buy' ? movie.price_buy : movie.price_rent;
        // Добавяне на надценка за VHS формат
        if (format === 'VHS') {
            finalPrice = type === 'buy'
                ? (parseFloat(movie.price_buy) + 5).toFixed(2)
                : (parseFloat(movie.price_rent) + 2).toFixed(2);
        }

        const cartItem = {
            ...movie,
            orderType: type,
            format: format,
            finalPrice: finalPrice
        };

        const existingCart = JSON.parse(localStorage.getItem('cart') || '[]');
        localStorage.setItem('cart', JSON.stringify([...existingCart, cartItem]));
        window.dispatchEvent(new Event('storage')); // Известяване на Navigation компонента за промяна

        showToast(`"${movie.title}" (${format}) е добавен в количката!`, 'success');
    };

    // --- Админ функция: Ръчно обновяване на наличност (DVD/VHS) ---
    const updateStock = async (addAmount: number, format: 'DVD' | 'VHS') => {
        if (!movie) return;

        const currentDvd = Number(movie.stock_dvd) || 0;
        const currentVhs = Number(movie.stock_vhs) || 0;

        const newDvdStock = format === 'DVD' ? Math.max(0, currentDvd + addAmount) : currentDvd;
        const newVhsStock = format === 'VHS' ? Math.max(0, currentVhs + addAmount) : currentVhs;
        const targetedNewStock = format === 'DVD' ? newDvdStock : newVhsStock;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${movie.id}/stock`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    stock_dvd: newDvdStock,
                    stock_vhs: newVhsStock,
                    newStock: targetedNewStock,
                    type: format === 'DVD' ? 'dvd' : 'vhs'
                })
            });

            if (res.ok) {
                const updatedData = await res.json();
                // Локално обновяване на информацията за филма за мигновена визуална реакция
                setMovie(prev => prev ? {
                    ...prev,
                    stock_dvd: updatedData.stock_dvd !== undefined ? updatedData.stock_dvd : newDvdStock,
                    stock_vhs: updatedData.stock_vhs !== undefined ? updatedData.stock_vhs : newVhsStock
                } : null);

                showToast(`Складът за ${format} е обновен!`, 'success');
            } else {
                showToast("Грешка при комуникация със сървъра.", 'error');
            }
        } catch (err) {
            showToast("Грешка при комуникация със сървъра.", 'error');
        }
    };

    // Функция за определяне на пътя към изображението (качено или локално)
    const getImageSrc = () => {
        if (!movie) return "/hero-cinema.jpg";
        if (movie.image_url && movie.image_url !== "") {
            return `${process.env.NEXT_PUBLIC_API_URL}/uploads/${movie.image_url}`;
        }
        // Fallback: генериране на име на файл от заглавието
        const name = movie.title.toLowerCase().trim()
            .replace(/&/g, '')
            .replace(/[^\w\sа-яА-Я-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-');
        return `/${name}.jpg`;
    };

    // Рендериране при зареждане или липсващ филм
    if (loading) return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-white italic tracking-widest font-black uppercase">Зареждане...</div>;
    if (!movie) return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-white font-black uppercase text-center px-4">Артикулът не е намерен.</div>;

    const dvdStock = movie.stock_dvd !== undefined && movie.stock_dvd !== null ? Number(movie.stock_dvd) : 0;
    const vhsStock = movie.stock_vhs !== undefined && movie.stock_vhs !== null ? Number(movie.stock_vhs) : 0;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 md:pt-32 pb-20 px-4 md:px-6 font-sans relative">

            {/* --- Toast Известие (UI) --- */}
            <div className={`fixed bottom-6 right-6 z-[300] transition-all duration-500 transform ${toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
                <div className={`px-6 py-4 border backdrop-blur-md shadow-2xl flex items-center gap-3 ${toast.type === 'error' ? 'bg-red-900/20 border-red-600/50 text-red-500' : 'bg-[#111] border-blue-600/30 text-blue-500'}`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {toast.type === 'error'
                            ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        }
                    </svg>
                    <p className="text-[11px] font-black uppercase tracking-widest text-white">{toast.message}</p>
                </div>
            </div>

            {/* --- Трейлър Модал (YouTube Embed) --- */}
            {showTrailer && movie.trailer_url && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/95 backdrop-blur-md p-4 animate-in fade-in duration-300">
                    <div className="relative w-full max-w-5xl aspect-video bg-black shadow-2xl border border-white/10">
                        <button
                            onClick={() => setShowTrailer(false)}
                            className="absolute -top-12 right-0 text-white hover:text-red-500 transition-colors flex items-center gap-2 font-black uppercase text-sm tracking-widest"
                        >
                            Затвори [✕]
                        </button>
                        <iframe
                            src={getYoutubeEmbedUrl(movie.trailer_url)}
                            className="w-full h-full"
                            allow="autoplay; encrypted-media"
                            allowFullScreen
                        />
                    </div>
                </div>
            )}

            <div className="max-w-6xl mx-auto">
                <Link href="/" className="inline-block mb-6 md:mb-12 text-xs font-bold uppercase tracking-[0.3em] text-gray-500 hover:text-blue-500 transition">
                    [ ← ОБРАТНО В КАТАЛОГА ]
                </Link>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-16 items-start mb-16 md:mb-24">

                    {/* --- Лява колона: 3D Visualizer (Perspective & Card Flip) --- */}
                    <div className="lg:col-span-4 flex flex-col items-center">
                        <div className="relative w-full aspect-[2/3] max-w-[380px] group [perspective:3000px]">
                            <div className={`relative w-full h-full transition-transform duration-[1.2s] [transform-style:preserve-3d] ${viewMode !== 'cover' ? '[transform:rotateY(180deg)]' : ''}`}>

                                {/* Front: Обложка на филма */}
                                <div className="absolute inset-0 [backface-visibility:hidden] z-20">
                                    <div className="relative h-full w-full bg-[#050505] rounded-r-[4px] rounded-l-[2px] shadow-[25px_25px_80px_rgba(0,0,0,0.9)] overflow-hidden border border-white/10">
                                        <img src={getImageSrc()} className="w-full h-full object-cover opacity-90" alt="Box Cover" />
                                        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.03] to-white/[0.08] pointer-events-none" />
                                        <div className="absolute left-0 top-0 bottom-0 w-[10px] bg-gradient-to-r from-black/80 via-black/20 to-transparent z-10" />
                                        <div className="absolute left-0 top-0 bottom-0 w-[1px] bg-white/20 z-20" />
                                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-600 shadow-[2px_0_20_rgba(37,99,235,0.8)] z-30 opacity-70" />
                                    </div>
                                </div>

                                {/* Back: Диск или Касета */}
                                <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] bg-[#080808] flex items-center justify-center rounded-lg border border-white/5 shadow-2xl overflow-hidden">
                                    {viewMode === 'disc' && (
                                        <div className="flex flex-col items-center justify-center w-full h-full">
                                            <div className="relative w-[85%] aspect-square rounded-full overflow-hidden border border-white/10 shadow-[0_0_60px_rgba(37,99,235,0.15)]">
                                                <img src={getImageSrc()} className="absolute inset-0 w-full h-full object-cover scale-150 rotate-[-15deg] opacity-60 mix-blend-lighten" style={{ clipPath: 'circle(50% at 50% 50%)' }} />
                                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-[#0a0a0a] rounded-full border-4 border-[#1a1a1a] z-10 shadow-inner" />
                                            </div>
                                            <p className="absolute bottom-6 text-[7px] font-black uppercase tracking-[0.4em] text-blue-500 opacity-40">DVD VIDEO • PHYSICAL MEDIA</p>
                                        </div>
                                    )}

                                    {viewMode === 'cassette' && (
                                        <div className="flex flex-col items-center justify-center w-full h-full p-4">
                                            <div className="w-full aspect-[1.6/1] bg-[#0c0c0c] border-2 border-white/5 rounded-sm relative shadow-2xl flex flex-col p-3">
                                                <div className="flex justify-between h-[60%] gap-3">
                                                    <div className="flex-1 bg-black/60 rounded-sm border border-white/5 relative overflow-hidden">
                                                        <img src={getImageSrc()} className="w-full h-full object-cover opacity-20 grayscale scale-125" />
                                                        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/40" />
                                                    </div>
                                                    <div className="flex-1 bg-black/60 rounded-sm border border-white/5 relative overflow-hidden">
                                                        <img src={getImageSrc()} className="w-full h-full object-cover opacity-20 grayscale scale-125 translate-x-[-20%]" />
                                                        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/40" />
                                                    </div>
                                                </div>
                                                <div className="mt-auto h-1/4 bg-white/5 border border-white/10 rounded-sm flex items-center px-3 overflow-hidden">
                                                    <div className="w-1 h-full bg-red-600 mr-3" />
                                                    <span className="text-[7px] font-mono text-gray-400 uppercase tracking-widest truncate">
                                                        VHS MASTER • {movie.title} • HQ RECORDING
                                                    </span>
                                                </div>
                                            </div>
                                            <p className="absolute bottom-6 text-[7px] font-black uppercase tracking-[0.4em] text-red-600 opacity-40">VHS CASSETTE • ANALOG MEDIA</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Контроли за преглед на физическия носител */}
                        <div className="mt-8 flex flex-col gap-2 w-full max-w-[380px]">
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setViewMode(viewMode === 'disc' ? 'cover' : 'disc')}
                                    className={`flex-1 flex items-center justify-center gap-2 border px-4 py-4 transition-all active:scale-95 rounded-sm ${viewMode === 'disc' ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'}`}
                                >
                                    <span className="text-[11px] font-black uppercase tracking-widest italic">
                                        {viewMode === 'disc' ? 'Виж обложката' : 'Виж диска'}
                                    </span>
                                </button>

                                <button
                                    onClick={() => setViewMode(viewMode === 'cassette' ? 'cover' : 'cassette')}
                                    className={`flex-1 flex items-center justify-center gap-2 border px-4 py-4 transition-all active:scale-95 rounded-sm ${viewMode === 'cassette' ? 'bg-red-700 border-red-700 text-white' : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'}`}
                                >
                                    <span className="text-[11px] font-black uppercase tracking-widest italic">
                                        {viewMode === 'cassette' ? 'Виж обложката' : 'Виж касетата'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* --- Дясна колона: Детайли, Трейлър и Цени --- */}
                    <div className="lg:col-span-8 flex flex-col">
                        <div className="mb-10">
                            <div className="flex items-center gap-4 mb-4">
                                <span className="text-blue-600 font-black uppercase tracking-[0.4em] text-xs italic">
                                    {(Array.isArray(movie.category) ? movie.category.join(' / ') : movie.category || '').toUpperCase()} EDITION
                                </span>
                            </div>

                            <h1 className="text-5xl md:text-7xl lg:text-8xl font-black uppercase italic tracking-tighter leading-tight lg:leading-[0.85] mb-8 text-white">
                                {movie.title}
                            </h1>

                            {/* Бутон за пускане на трейлъра */}
                            {movie.trailer_url && movie.trailer_url.trim() !== "" && (
                                <button
                                    onClick={() => setShowTrailer(true)}
                                    className="flex items-center gap-3 bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-600/30 px-8 py-4 transition-all duration-300 rounded shadow-lg group"
                                >
                                    <svg className="w-5 h-5 fill-current group-hover:scale-110 transition-transform" viewBox="0 0 24 24">
                                        <path d="M8 5v14l11-7z" />
                                    </svg>
                                    <span className="text-[11px] font-black uppercase tracking-widest">Гледай Трейлър</span>
                                </button>
                            )}
                        </div>

                        {/* Описание на филма */}
                        <div className="bg-[#111] p-6 md:p-8 border-l-2 border-red-600 mb-12">
                            <p className="text-gray-300 text-lg md:text-xl leading-relaxed italic font-light">
                                {movie.description || "Властта е залогът в битката на живот и смърт... Очаквайте скоро пълно описание."}
                            </p>
                        </div>

                        {/* Секция за покупки и наеми по формати */}
                        <div className="bg-[#111] border border-white/5 rounded-sm p-6 md:p-8 mb-12">
                            <div className="flex flex-col md:flex-row justify-between md:items-end border-b border-white/10 pb-6 mb-8 gap-4">
                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-[0.3em] text-gray-500 mb-4">Наличност по формат</h3>
                                    <div className="flex flex-wrap gap-3">
                                        <div className="flex items-center gap-3 bg-[#1A1E29] border border-blue-900/50 px-5 py-2.5 rounded-sm">
                                            <span className="text-gray-400 text-sm">💿</span>
                                            <span className="text-xs font-bold text-blue-200 uppercase tracking-widest">DVD: {dvdStock} БР.</span>
                                        </div>
                                        <div className="flex items-center gap-3 bg-[#2A1515] border border-red-900/50 px-5 py-2.5 rounded-sm">
                                            <span className="text-gray-400 text-sm">📼</span>
                                            <span className="text-xs font-bold text-red-200 uppercase tracking-widest">VHS: {vhsStock} БР.</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-left md:text-right">
                                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Доставка до</p>
                                    <p className="text-base font-black text-white uppercase tracking-widest">24-48 ЧАСА</p>
                                </div>
                            </div>

                            {/* Карти за покупка/наем (DVD и VHS) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                {/* DVD Секция */}
                                <div className="bg-[#161616] border border-white/5 p-8 flex flex-col justify-between group hover:border-blue-500/30 transition-colors">
                                    <div>
                                        <div className="flex justify-between items-center mb-10">
                                            <div className="bg-blue-600 px-4 py-1.5 -skew-x-12">
                                                <span className="block skew-x-12 text-[11px] font-black text-white uppercase italic tracking-widest">Digital Disk</span>
                                            </div>
                                            <span className="text-4xl font-black italic tracking-tighter">{movie.price_buy}€</span>
                                        </div>
                                        <button
                                            onClick={() => handleAddToCart('buy', 'DVD')}
                                            disabled={dvdStock <= 0}
                                            className="w-full bg-white text-black py-6 text-sm font-black uppercase tracking-[0.2em] hover:bg-blue-600 hover:text-white transition-all active:scale-95 mb-4 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {dvdStock > 0 ? 'Купи DVD Format' : 'Изчерпано'}
                                        </button>
                                        <button
                                            onClick={() => handleAddToCart('rent', 'DVD')}
                                            disabled={dvdStock <= 0}
                                            className="w-full bg-transparent border border-white/20 text-gray-300 py-5 text-xs font-black uppercase tracking-[0.2em] hover:bg-white/10 hover:text-white transition-all active:scale-95 mb-8 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Наеми DVD — {movie.price_rent}€
                                        </button>
                                    </div>
                                    <div className="flex justify-center gap-8 opacity-40 group-hover:opacity-100 transition-opacity">
                                        <span className="text-[10px] font-black tracking-widest uppercase text-gray-400">4K Master</span>
                                        <span className="text-[10px] font-black tracking-widest uppercase text-gray-400">Dolby Audio</span>
                                    </div>
                                </div>

                                {/* VHS Секция */}
                                <div className="bg-[#161616] border border-white/5 p-8 flex flex-col justify-between group hover:border-red-600/30 transition-colors">
                                    <div>
                                        <div className="flex justify-between items-center mb-10">
                                            <div className="bg-red-600 px-4 py-1.5 -skew-x-12">
                                                <span className="block skew-x-12 text-[11px] font-black text-white uppercase italic tracking-widest">Analog Tape</span>
                                            </div>
                                            <span className="text-4xl font-black italic tracking-tighter">{(parseFloat(movie.price_buy) + 5).toFixed(2)}€</span>
                                        </div>
                                        <button
                                            onClick={() => handleAddToCart('buy', 'VHS')}
                                            disabled={vhsStock <= 0}
                                            className="w-full bg-[#0a0a0a] border border-white/20 text-white py-6 text-sm font-black uppercase tracking-[0.2em] hover:bg-red-600 hover:border-red-600 transition-all active:scale-95 mb-4 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {vhsStock > 0 ? 'Купи VHS Касета' : 'Изчерпано'}
                                        </button>
                                        <button
                                            onClick={() => handleAddToCart('rent', 'VHS')}
                                            disabled={vhsStock <= 0}
                                            className="w-full bg-transparent border border-white/20 text-gray-300 py-5 text-xs font-black uppercase tracking-[0.2em] hover:bg-red-600/20 hover:text-white transition-all active:scale-95 mb-8 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Наеми VHS — {(parseFloat(movie.price_rent) + 2).toFixed(2)}€
                                        </button>
                                    </div>
                                    <div className="flex justify-center gap-8 opacity-40 group-hover:opacity-100 transition-opacity">
                                        <span className="text-[10px] font-black tracking-widest uppercase text-gray-400">PAL / NTSC</span>
                                        <span className="text-[10px] font-black tracking-widest uppercase text-gray-400">Vintage Grade</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* --- Админ Панел: Управление на наличност (само за админ потребител) --- */}
                        {user?.email === 'admin@dvdshop.com' && (
                            <div className="p-6 bg-blue-900/10 border border-blue-500/30 mb-12 flex flex-col md:flex-row gap-8">
                                <div className="flex-1">
                                    <h3 className="text-blue-500 text-xs font-black uppercase tracking-widest mb-4">
                                        ⚙️ Админ: DVD Наличност ({dvdStock})
                                    </h3>
                                    <div className="flex flex-wrap gap-2">
                                        <button onClick={() => updateStock(-1, 'DVD')} className="w-12 h-12 bg-black border border-white/10 hover:bg-red-600 transition-all font-black text-xl flex items-center justify-center">-1</button>
                                        <button onClick={() => updateStock(1, 'DVD')} className="w-12 h-12 bg-black border border-white/10 hover:bg-green-600 transition-all font-black text-xl flex items-center justify-center">+1</button>
                                        <button onClick={() => updateStock(10, 'DVD')} className="px-6 h-12 bg-blue-600 text-white hover:bg-white hover:text-black transition-all text-[10px] font-black uppercase tracking-widest shadow-xl">+ 10</button>
                                    </div>
                                </div>
                                <div className="flex-1">
                                    <h3 className="text-red-500 text-xs font-black uppercase tracking-widest mb-4">
                                        ⚙️ Админ: VHS Наличност ({vhsStock})
                                    </h3>
                                    <div className="flex flex-wrap gap-2">
                                        <button onClick={() => updateStock(-1, 'VHS')} className="w-12 h-12 bg-black border border-white/10 hover:bg-red-600 transition-all font-black text-xl flex items-center justify-center">-1</button>
                                        <button onClick={() => updateStock(1, 'VHS')} className="w-12 h-12 bg-black border border-white/10 hover:bg-green-600 transition-all font-black text-xl flex items-center justify-center">+1</button>
                                        <button onClick={() => updateStock(10, 'VHS')} className="px-6 h-12 bg-red-700 text-white hover:bg-white hover:text-black transition-all text-[10px] font-black uppercase tracking-widest shadow-xl">+ 10</button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>


                {/* --- Секция: Потребителски Ревюта --- */}
                <div className="border-t border-white/10 pt-16 md:pt-24 mt-8">
                    <h2 className="text-4xl md:text-5xl font-black uppercase italic mb-12 md:mb-16 border-l-4 border-yellow-500 pl-6 text-yellow-500">Мнения на потребители</h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
                        {/* Форма за добавяне на ревю */}
                        <div className="bg-[#111] p-8 md:p-12 border border-white/5 h-fit shadow-2xl">
                            <h3 className="text-xs font-black uppercase tracking-[0.3em] mb-8 text-gray-500 italic">● Остави своята оценка</h3>
                            <form onSubmit={submitReview} className="space-y-8">
                                <div className="flex gap-3">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button key={star} type="button" onClick={() => setRating(star)} className={`text-4xl transition-all ${star <= rating ? 'text-yellow-500 scale-110' : 'text-gray-700 hover:text-yellow-600'}`}>★</button>
                                    ))}
                                </div>
                                <textarea
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    placeholder="НАПИШЕТЕ ВАШИЯ КОМЕНТАР ТУК..."
                                    className="w-full bg-black/60 border border-white/10 p-6 text-base font-medium focus:border-yellow-500 outline-none h-48 transition-colors italic text-white"
                                    required
                                />
                                <button type="submit" className="w-full bg-yellow-500 text-black py-5 font-black uppercase text-xs tracking-[0.2em] hover:bg-white transition-all active:scale-95 shadow-xl">ИЗПРАТИ ОТЗИВ</button>
                            </form>
                        </div>
                        {/* Списък с ревюта */}
                        <div className="space-y-10 max-h-[600px] overflow-y-auto pr-4 custom-scrollbar">
                            {reviews.length > 0 ? reviews.map((rev: Review) => (
                                <div key={rev.id} className="border-b border-white/5 pb-8 group">
                                    <div className="flex justify-between items-center mb-4">
                                        <p className="font-black uppercase italic text-sm md:text-base text-white group-hover:text-yellow-500 transition-colors">{rev.user_name}</p>
                                        <div className="text-yellow-500 text-sm">{"★".repeat(rev.rating)}{"☆".repeat(5 - rev.rating)}</div>
                                    </div>
                                    <p className="text-gray-400 text-base md:text-lg leading-relaxed italic font-light">&quot;{rev.comment}&quot;</p>
                                    <p className="text-[10px] text-gray-600 uppercase font-black tracking-widest mt-6">{new Date(rev.created_at).toLocaleDateString('bg-BG')}</p>
                                </div>
                            )) : (
                                <div className="text-center py-24 bg-white/5 border border-dashed border-white/10">
                                    <p className="text-gray-600 text-sm font-bold uppercase tracking-widest italic">Все още няма ревюта.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
'use client';
import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AdminEditModal from '@/components/AdminEditModal';

interface User {
    name: string;
    email: string;
    role?: string;
}

// 🔥 1. Премахната колона stock от интерфейса
interface Movie {
    id: number;
    title: string;
    category: string | string[];
    price_buy: string;
    price_rent: string;
    description?: string;
    image_url?: string;
    is_new?: boolean;
    stock_dvd: number;
    stock_vhs: number;
}

interface MovieCardProps {
    movie: Movie;
    user: User | null;
    onEdit: (movie: Movie) => void;
    likedMovieIds: number[];
    toggleWishlist: (productId: number, title: string) => Promise<void>;
    addToCart: (product: Movie) => void;
    updateStock: (productId: number, addAmount: number, type: 'dvd' | 'vhs') => void;
}

export default function Home() {
    const [products, setProducts] = useState<Movie[]>([]);
    const [likedMovieIds, setLikedMovieIds] = useState<number[]>([]);
    const [mounted, setMounted] = useState(false);
    const [editingMovie, setEditingMovie] = useState<Movie | null>(null);

    const searchParams = useSearchParams();
    const query = searchParams.get('search')?.toLowerCase() || "";
    const selectedCategory = searchParams.get('category')?.toLowerCase() || "";
    const catalogRef = useRef<HTMLDivElement>(null);

    const [user, setUser] = useState<User | null>(null);
    const [toast, setToast] = useState<{ message: string, visible: boolean, type?: 'success' | 'error' }>({ message: '', visible: false, type: 'success' });

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, visible: true, type });
        setTimeout(() => {
            setToast(prev => ({ ...prev, visible: false }));
        }, 3000);
    };

    const isFiltering = selectedCategory !== "" || query !== "";

    useEffect(() => {
        const checkUser = () => {
            if (typeof window !== 'undefined') {
                const stored = localStorage.getItem('user');
                if (stored) {
                    try {
                        const parsedUser = JSON.parse(stored);
                        setUser(parsedUser);
                    } catch (e) {
                        setUser(null);
                    }
                } else {
                    setUser(null);
                }
            }
        };
        checkUser();
        window.addEventListener('storage', checkUser);
        return () => window.removeEventListener('storage', checkUser);
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            setMounted(true);
            fetch(`${process.env.NEXT_PUBLIC_API_URL}/products`, { cache: 'no-store' })
                .then(res => res.json())
                .then(data => {
                    setProducts(Array.isArray(data) ? data : []);
                })
                .catch(err => console.error("Грешка:", err));
        }, 0);

        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        const syncWishlist = async () => {
            if (mounted && user?.email) {
                try {
                    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/wishlist/${user.email}`);
                    if (res.ok) {
                        const data = await res.json();
                        if (Array.isArray(data)) {
                            const ids = data.map((item: { id: number }) => item.id);
                            setLikedMovieIds(ids);
                        }
                    }
                } catch (err) {
                    console.error("Грешка при синхронизация:", err);
                }
            }
        };
        syncWishlist();
    }, [mounted, user]);

    useEffect(() => {
        if (isFiltering && catalogRef.current) {
            catalogRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [isFiltering]);

    const addToCart = (product: Movie) => {
        const cartItem = {
            ...product,
            orderType: 'buy',
            finalPrice: product.price_buy
        };
        const existingCart = JSON.parse(localStorage.getItem('cart') || '[]');
        localStorage.setItem('cart', JSON.stringify([...existingCart, cartItem]));
        window.dispatchEvent(new Event('storage'));
        showToast(`${product.title} е добавен в количката!`, 'success');
    };

    const toggleWishlist = async (productId: number, title: string) => {
        if (!user || !user.email) {
            showToast("Моля, влезте в профила си!", 'error');
            return;
        }
        const isLiked = likedMovieIds.includes(productId);
        const backendUrl = `${process.env.NEXT_PUBLIC_API_URL}`;

        try {
            const url = isLiked
                ? `${backendUrl}/wishlist/${user.email}/${productId}`
                : `${backendUrl}/wishlist`;

            const res = await fetch(url, {
                method: isLiked ? 'DELETE' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: isLiked ? null : JSON.stringify({
                    user_email: user.email,
                    product_id: productId
                }),
            });

            if (res.ok) {
                setLikedMovieIds(prev => isLiked
                    ? prev.filter(id => id !== productId)
                    : [...prev, productId]
                );
                window.dispatchEvent(new Event('wishlistUpdate'));
                window.dispatchEvent(new Event('storage'));
                showToast(isLiked ? "Премахнато от любими." : "Добавено в любими!", 'success');
            }
        } catch (err) {
            showToast("Няма връзка със сървъра. Опитайте пак.", 'error');
        }
    };

    const updateStock = async (productId: number, addAmount: number, type: 'dvd' | 'vhs') => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        const currentStock = type === 'dvd' ? product.stock_dvd : product.stock_vhs;
        const newStock = (currentStock || 0) + addAmount;
        if (newStock < 0) return;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${productId}/stock`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newStock, type })
            });

            if (res.ok) {
                setProducts(prev => prev.map(p =>
                    p.id === productId
                        ? { ...p, [type === 'dvd' ? 'stock_dvd' : 'stock_vhs']: newStock }
                        : p
                ));
            }
        } catch (err) {
            console.error("Грешка при обновяване:", err);
        }
    };

    if (!mounted) return <div className="min-h-screen bg-[#0a0a0a]" />;

    const validProducts = Array.isArray(products) ? products : [];
    const newMovies = validProducts.filter(movie => movie.is_new === true);

    const filteredMovies = validProducts.filter(movie => {
        const matchesSearch = movie.title?.toLowerCase().includes(query);
        const movieGenres = Array.isArray(movie.category) ? movie.category : [movie.category || ''];
        const matchesCategory = selectedCategory ? movieGenres.some(g => g.toLowerCase() === selectedCategory.toLowerCase()) : true;
        return matchesSearch && matchesCategory;
    });

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white font-sans relative">
            <div className={`fixed bottom-6 right-6 z-[200] transition-all duration-500 transform ${toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
                <div className={`px-6 py-4 border backdrop-blur-md shadow-2xl flex items-center gap-3 ${toast.type === 'error' ? 'bg-red-900/20 border-red-600/50 text-red-500' : 'bg-[#111] border-blue-600/30 text-blue-500'}`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {toast.type === 'error'
                            ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        }
                    </svg>
                    <p className="text-[10px] font-black uppercase tracking-widest text-white">{toast.message}</p>
                </div>
            </div>

            {!isFiltering && (
                <section className="relative h-[60vh] md:h-[70vh] w-full flex items-center justify-center overflow-hidden">
                    <div className="absolute inset-0 z-0">
                        <img src="/hero-cinema.jpg" alt="Hero" className="w-full h-full object-cover opacity-40" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-transparent" />
                    </div>
                    <div className="relative z-10 text-center px-4 md:px-6">
                        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tighter italic mb-4">
                            CineMedia-Shop <span className="text-blue-600">PREMIUM</span>
                        </h1>
                        <p className="text-gray-400 uppercase tracking-[0.2em] md:tracking-[0.4em] font-bold mb-8 text-[10px] md:text-sm">
                            НАЙ-ДОБРИТЕ ЗАГЛАВИЯ НА ЕДНО МЯСТО
                        </p>
                        <button
                            onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
                            className="bg-white text-black px-8 md:px-12 py-3 md:py-4 font-black uppercase text-[10px] md:text-xs tracking-widest hover:bg-blue-600 hover:text-white transition-all shadow-xl"
                        >
                            ВИЖ КАТАЛОГА
                        </button>
                    </div>
                </section>
            )}

            {newMovies.length > 0 && !isFiltering && (
                <section className="max-w-[1500px] mx-auto px-4 sm:px-8 pt-16 md:pt-24">
                    <div className="flex items-center gap-4 mb-8 md:mb-12 border-l-4 border-blue-600 pl-4 md:pl-6">
                        <h2 className="text-2xl md:text-4xl font-black uppercase tracking-tighter italic text-white">NEW MOVIES</h2>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-10">
                        {newMovies.map((movie) => (
                            <MovieCard key={movie.id} movie={movie} user={user} onEdit={setEditingMovie} likedMovieIds={likedMovieIds} toggleWishlist={toggleWishlist} addToCart={addToCart} updateStock={updateStock} />
                        ))}
                    </div>
                </section>
            )}

            <main ref={catalogRef} className={`max-w-[1500px] mx-auto px-4 sm:px-8 py-16 md:py-24 scroll-mt-32 ${isFiltering ? 'pt-32 md:pt-40' : ''}`}>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 mb-12 md:mb-16 border-l-4 border-blue-600 pl-4 md:pl-6">
                    <h2 className="text-2xl md:text-4xl font-black uppercase tracking-tighter italic text-white">
                        {selectedCategory ? `${selectedCategory.toUpperCase()} Movies` : 'НАШИЯТ КАТАЛОГ'}
                    </h2>

                    {user?.email === 'admin@dvdshop.com' && (
                        <button
                            // 🔥 2. ПРЕМАХНАТО stock ОТ ТУК
                            onClick={() => setEditingMovie({ id: 0, title: '', description: '', price_buy: '0', price_rent: '0', category: [], is_new: true, stock_dvd: 10, stock_vhs: 5 })}
                            className="w-full sm:w-auto bg-blue-600 hover:bg-white hover:text-black text-white px-8 py-3 font-black uppercase text-[10px] tracking-widest transition-all shadow-lg shadow-blue-500/20 active:scale-95"
                        >
                            + ДОБАВИ НОВ ФИЛМ
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-10">
                    {filteredMovies.map((movie) => (
                        <MovieCard key={movie.id} movie={movie} user={user} onEdit={setEditingMovie} likedMovieIds={likedMovieIds} toggleWishlist={toggleWishlist} addToCart={addToCart} updateStock={updateStock} />
                    ))}
                </div>
            </main>

            {editingMovie && (
                <AdminEditModal
                    movie={editingMovie}
                    onClose={() => setEditingMovie(null)}
                    onUpdate={() => {
                        setEditingMovie(null);
                        window.location.reload();
                    }}
                />
            )}
        </div>
    );
}

function MovieCard({ movie, user, onEdit, likedMovieIds, toggleWishlist, addToCart, updateStock }: MovieCardProps) {
    const isLiked = likedMovieIds.includes(movie.id);

    const getImageSrc = () => {
        if (movie.image_url && movie.image_url !== "") {
            return `${process.env.NEXT_PUBLIC_API_URL}/uploads/${movie.image_url}`;
        }
        const name = movie.title.toLowerCase().trim().replace(/&/g, '').replace(/[^\w\sа-яА-Я-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
        return `/${name}.jpg`;
    };

    return (
        <div className="group relative">
            <div className="relative aspect-[2/3] overflow-hidden bg-[#111] border border-white/5 group-hover:border-blue-500 transition-all duration-500 shadow-2xl">
                <Link href={`/movie/${movie.id}`}>
                    <img src={getImageSrc()} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition duration-700 cursor-pointer" alt={movie.title} onError={(e) => { e.currentTarget.src = "/hero-cinema.jpg" }} />
                </Link>

                {user?.email === 'admin@dvdshop.com' && (
                    <button
                        onClick={(e) => {
                            e.preventDefault();
                            onEdit(movie);
                        }}
                        className="absolute top-2 left-2 md:top-4 md:left-4 z-40 group/admin flex items-center gap-2"
                        title="Редактирай филм"
                    >
                        <div className="bg-black/60 backdrop-blur-xl border border-white/10 p-2 md:p-2.5 rounded-xl text-yellow-500 shadow-2xl group-hover/admin:bg-yellow-500 group-hover/admin:text-black transition-all duration-300">
                            <svg className="w-3 h-3 md:w-4 md:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                        </div>
                    </button>
                )}

                <button
                    onClick={() => toggleWishlist(movie.id, movie.title)}
                    className={`absolute top-2 right-2 md:top-4 md:right-4 z-20 p-2 backdrop-blur-md border border-white/10 rounded-full transition-colors ${isLiked ? 'bg-red-600 border-red-600' : 'bg-black/60 hover:bg-red-600'}`}
                >
                    <svg className={`w-3 h-3 md:w-4 md:h-4 text-white ${isLiked ? 'fill-white' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                </button>

                <div className="absolute inset-0 hidden md:flex items-end p-4 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-t from-black/80 to-transparent pointer-events-none">
                    <button
                        // 🔥 3. Проверката за изчерпан е само за DVD и VHS
                        disabled={movie.stock_dvd <= 0 && movie.stock_vhs <= 0}
                        onClick={(e) => { e.preventDefault(); addToCart(movie); }}
                        className={`w-full py-3 font-black text-[10px] uppercase tracking-widest active:scale-95 transition pointer-events-auto ${(movie.stock_dvd > 0 || movie.stock_vhs > 0) ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-500 cursor-not-allowed'}`}
                    >
                        {(movie.stock_dvd > 0 || movie.stock_vhs > 0) ? 'ДОБАВИ В КОЛИЧКАТА' : 'ИЗЧЕРПАН'}
                    </button>
                </div>
            </div>

            <div className="mt-3 md:mt-5 space-y-1 md:space-y-2">
                <div className="flex flex-wrap gap-1">
                    {(Array.isArray(movie.category) ? movie.category : [movie.category || '']).map((genre, idx) => (
                        genre && (
                            <span key={idx} className="bg-blue-600/10 text-blue-500 text-[6px] md:text-[8px] font-black uppercase px-1.5 md:px-2 py-0.5 rounded border border-blue-500/20 tracking-widest">
                                {genre}
                            </span>
                        )
                    ))}
                </div>

                <Link href={`/movie/${movie.id}`}>
                    <h3 className="text-sm md:text-lg font-bold uppercase tracking-tight group-hover:text-blue-400 transition truncate italic cursor-pointer">{movie.title}</h3>
                </Link>

                <div className="flex flex-col gap-1">
                    <p className="text-sm md:text-xl font-black">{movie.price_buy} EUR</p>

                    <div className="flex justify-between items-center text-[8px] md:text-[9px] font-black uppercase tracking-tighter">
                        <span className={(movie.stock_dvd || 0) > 0 ? 'text-green-500' : 'text-red-500 opacity-50'}>DVD: {movie.stock_dvd || 0} БР.</span>
                        <span className={(movie.stock_vhs || 0) > 0 ? 'text-blue-400' : 'text-red-500 opacity-50'}>VHS: {movie.stock_vhs || 0} БР.</span>
                    </div>
                </div>

                {user?.email === 'admin@dvdshop.com' && (
                    <div className="mt-2 space-y-2 pt-2 border-t border-white/5">
                        <div className="flex items-center gap-1">
                            <span className="text-[7px] font-bold text-gray-500 w-6">DVD</span>
                            <button onClick={(e) => { e.preventDefault(); updateStock(movie.id, -1, 'dvd'); }} className="flex-1 bg-white/5 hover:bg-red-600 px-1 py-1 text-[9px] font-black transition-all">-1</button>
                            <button onClick={(e) => { e.preventDefault(); updateStock(movie.id, 1, 'dvd'); }} className="flex-1 bg-white/5 hover:bg-green-600 px-1 py-1 text-[9px] font-black transition-all">+1</button>
                            <button onClick={(e) => { e.preventDefault(); updateStock(movie.id, 5, 'dvd'); }} className="flex-1 bg-blue-600/20 text-blue-500 hover:bg-blue-600 hover:text-white px-1 py-1 text-[9px] font-black transition-all">+5</button>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-[7px] font-bold text-gray-500 w-6">VHS</span>
                            <button onClick={(e) => { e.preventDefault(); updateStock(movie.id, -1, 'vhs'); }} className="flex-1 bg-white/5 hover:bg-red-600 px-1 py-1 text-[9px] font-black transition-all">-1</button>
                            <button onClick={(e) => { e.preventDefault(); updateStock(movie.id, 1, 'vhs'); }} className="flex-1 bg-white/5 hover:bg-green-600 px-1 py-1 text-[9px] font-black transition-all">+1</button>
                            <button onClick={(e) => { e.preventDefault(); updateStock(movie.id, 5, 'vhs'); }} className="flex-1 bg-purple-600/20 text-purple-400 hover:bg-purple-600 hover:text-white px-1 py-1 text-[9px] font-black transition-all">+5</button>
                        </div>
                    </div>
                )}

                <button
                    disabled={movie.stock_dvd <= 0 && movie.stock_vhs <= 0}
                    onClick={() => addToCart(movie)}
                    className={`md:hidden w-full py-2 font-black text-[8px] uppercase tracking-widest active:scale-95 transition mt-2 ${(movie.stock_dvd > 0 || movie.stock_vhs > 0) ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-500 cursor-not-allowed'}`}
                >
                    {(movie.stock_dvd > 0 || movie.stock_vhs > 0) ? 'КУПИ' : 'ИЗЧЕРПАН'}
                </button>
            </div>
        </div>
    );
}
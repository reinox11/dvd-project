'use client';
import Link from 'next/link';
import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

// Дефинираме интерфейс за типа данни на потребителя
interface UserData {
    id: number;
    name: string;
    email: string;
}

function NavbarContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname(); // Взимаме текущия път, за да следим за промени

    // Стейтове за броячите на количката и любимите
    const [cartCount, setCartCount] = useState(0);
    const [wishlistCount, setWishlistCount] = useState(0);

    // Стейт за избягване на грешки при хидратация (hydration mismatch)
    const [mounted, setMounted] = useState(false);

    // Стейт за съхранение на логнатия потребител
    const [user, setUser] = useState<UserData | null>(null);

    // Стейт, който контролира дали мобилното меню е отворено или затворено
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    // Ефект за първоначално зареждане на потребителя от localStorage и обновяване при смяна на страницата
    useEffect(() => {
        const initUser = () => {
            const stored = localStorage.getItem('user');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    setUser(parsed);
                } catch (e) {
                    console.error("Грешка при четене на потребител:", e);
                }
            } else {
                setUser(null); // Изчистваме стейта, ако няма логнат потребител
            }
            // Потвърждаваме, че компонентът е монтиран в браузъра
            setMounted(true);
        };

        initUser();
    }, [pathname]); // Ефектът се изпълнява отново при всяка промяна на URL-а

    // Ефект за обновяване на броячите в реално време
    useEffect(() => {
        const updateCounts = async () => {
            // 1. ОБНОВЯВАНЕ НА КОЛИЧКАТА
            const cart = JSON.parse(localStorage.getItem('cart') || '[]');
            setCartCount(cart.length);

            // 2. ОБНОВЯВАНЕ НА ЛЮБИМИТЕ (НОВАТА ЛОГИКА)
            // Взимаме бройката от локалното хранилище за техника и мърч
            const hardFavs = JSON.parse(localStorage.getItem('hardwareFavorites') || '[]');
            const merchFavs = JSON.parse(localStorage.getItem('merchFavorites') || '[]');

            // Започваме брояча със сумата от локалните любими
            let totalWishlist = hardFavs.length + merchFavs.length;

            const storedUser = localStorage.getItem('user');
            const currentUser = storedUser ? JSON.parse(storedUser) : user;

            // 3. ДОБАВЯНЕ НА ФИЛМИТЕ ОТ БЕКЕНДА (ако има логнат потребител)
            if (currentUser?.email) {
                try {
                    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/wishlist/count/${currentUser.email}`, {
                        cache: 'no-store'
                    });

                    const isJson = res.headers.get('content-type')?.includes('application/json');

                    if (res.ok && isJson) {
                        const data = await res.json();
                        // Добавяме броя на филмите към общата сума
                        totalWishlist += (data.count || 0);
                    }
                } catch (err) {
                    console.error("Wishlist fetch error:", err);
                }
            }

            // Накрая записваме общата сума (Филми + Техника + Мърч)
            setWishlistCount(totalWishlist);
        };

        if (mounted) updateCounts();

        // Слушаме за събития от други компоненти, за да обновим броячите веднага
        window.addEventListener('storage', updateCounts);
        window.addEventListener('wishlistUpdate', updateCounts);

        return () => {
            window.removeEventListener('storage', updateCounts);
            window.removeEventListener('wishlistUpdate', updateCounts);
        };
    }, [mounted, user]);

    // Функция за управление на търсачката чрез URL параметри
    const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        const params = new URLSearchParams(searchParams.toString());
        if (value) params.set('search', value); else params.delete('search');
        // Обновяваме URL-а без да презареждаме страницата
        router.push(`/?${params.toString()}`, { scroll: false });
    };

    // Ако компонентът още не е монтиран, показваме празен хедър (skeleton)
    if (!mounted) return <header className="bg-black h-[80px] md:h-[120px] w-full border-b border-gray-800" />;

    return (
        <header className="bg-black text-white w-full border-b border-gray-800 font-sans sticky top-0 z-[150] shadow-2xl">
            {/* ГОРНА ЧАСТ НА НАВБАРА */}
            <div className="container mx-auto px-4 py-4 md:py-5 flex items-center justify-between gap-4">

                {/* БУТОН ХАМБУРГЕР */}
                <button
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                    className="block md:hidden text-gray-400 hover:text-white"
                >
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {isMenuOpen ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
                        )}
                    </svg>
                </button>

                {/* ЛОГО */}
                <Link href="/" className="text-xl md:text-2xl font-black uppercase tracking-tighter hover:text-blue-500 transition shrink-0">
                    CINEMEDIA-SHOP
                </Link>

                {/* ДЕСКТОП ТЪРСАЧКА */}
                <div className="flex-1 max-w-xl mx-4 hidden md:block">
                    <input
                        type="text"
                        placeholder="Търси филми..."
                        defaultValue={searchParams.get('search') || ""}
                        onChange={handleSearch}
                        className="w-full bg-[#111] border border-[#333] px-4 py-2 rounded text-sm outline-none focus:border-blue-500 text-white transition"
                    />
                </div>

                {/* ИКОНИ И ПОТРЕБИТЕЛСКИ ПАНЕЛ */}
                <div className="flex items-center gap-3 md:gap-6">
                    <div className="hidden md:flex items-center gap-4">
                        {user ? (
                            <>
                                <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                                    ЗДРАВЕЙ, <span className="text-white font-black">{user.name}</span>
                                </span>
                                <button
                                    onClick={() => { localStorage.removeItem('user'); window.location.href = "/login"; }}
                                    className="text-[10px] bg-red-600 px-3 py-1.5 rounded font-black uppercase hover:bg-red-700 transition"
                                >
                                    ИЗХОД
                                </button>
                            </>
                        ) : (
                            <Link href="/login" className="text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-white transition">ВХОД</Link>
                        )}
                    </div>

                    {/* ❤️ ИКОНА ЛЮБИМИ С БРОЯЧ */}
                    <Link href="/wishlist" className="relative group">
                        <svg className="w-6 h-6 text-gray-400 group-hover:text-red-500 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                        </svg>
                        {wishlistCount > 0 && (
                            <span className="absolute -top-2 -right-2 bg-red-600 text-[9px] font-black h-4 w-4 flex items-center justify-center rounded-full border-2 border-black animate-in zoom-in duration-300">
                                {wishlistCount}
                            </span>
                        )}
                    </Link>

                    {/* 🛒 ИКОНА КОЛИЧКА С БРОЯЧ */}
                    <Link href="/cart" className="relative group">
                        <svg className="w-6 h-6 text-gray-400 group-hover:text-white transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"></path>
                        </svg>
                        {cartCount > 0 && (
                            <span className="absolute -top-2 -right-2 bg-blue-600 text-[9px] font-black h-4 w-4 flex items-center justify-center rounded-full border-2 border-black">
                                {cartCount}
                            </span>
                        )}
                    </Link>

                    {/* ПРОФИЛ */}
                    <Link href={user ? "/profile" : "/login"}>
                        <svg className="w-6 h-6 text-gray-400 hover:text-blue-500 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                    </Link>
                </div>
            </div>

            {/* МОБИЛНО МЕНЮ */}
            {isMenuOpen && (
                <div className="md:hidden bg-black border-t border-gray-900 px-6 py-6 space-y-6 animate-in slide-in-from-left duration-300">
                    <input
                        type="text"
                        placeholder="Търси филми..."
                        defaultValue={searchParams.get('search') || ""}
                        onChange={handleSearch}
                        className="w-full bg-[#111] border border-[#333] px-4 py-3 rounded text-sm text-white"
                    />

                    <ul className="space-y-4 text-sm font-bold uppercase tracking-widest text-gray-400">
                        <li><Link href="/?category=Action" onClick={() => setIsMenuOpen(false)} className="block hover:text-blue-500">Action</Link></li>
                        <li><Link href="/?category=Comedy" onClick={() => setIsMenuOpen(false)} className="block hover:text-blue-500">Comedy</Link></li>
                        <li><Link href="/?category=Drama" onClick={() => setIsMenuOpen(false)} className="block hover:text-blue-500">Drama</Link></li>
                        <li><Link href="/?category=Horror" onClick={() => setIsMenuOpen(false)} className="block hover:text-blue-500">Horror</Link></li>
                        <li><Link href="/?category=Sci-Fi" onClick={() => setIsMenuOpen(false)} className="block hover:text-blue-500">Sci-Fi</Link></li>
                        <li><Link href="/?category=Animation" onClick={() => setIsMenuOpen(false)} className="block hover:text-blue-500">Animation</Link></li>

                        {/* ДОБАВЕНИ В МОБИЛНОТО МЕНЮ: ТЕХНИКА И ФЕН АРТИКУЛИ */}
                        <li className="pt-2"><Link href="/hardware" onClick={() => setIsMenuOpen(false)} className="block text-white hover:text-blue-500 italic">Техника</Link></li>
                        <li><Link href="/merch" onClick={() => setIsMenuOpen(false)} className="block text-white hover:text-blue-500 italic">Фен Артикули</Link></li>

                        <li className="pt-4 border-t border-gray-800">
                            <Link href="/store" onClick={() => setIsMenuOpen(false)} className="text-blue-500 italic">КЪМ МАГАЗИНА</Link>
                        </li>
                    </ul>

                    {!user && (
                        <Link href="/login" onClick={() => setIsMenuOpen(false)} className="block bg-blue-600 text-center py-3 rounded font-black text-xs">ВХОД / РЕГИСТРАЦИЯ</Link>
                    )}
                    {user && (
                        <div className="pt-4 border-t border-gray-800">
                            <button
                                onClick={() => { localStorage.removeItem('user'); window.location.href = "/login"; }}
                                className="w-full bg-red-600 py-3 rounded font-black text-xs"
                            >
                                ИЗХОД ({user.name})
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* ДЕСКТОП ЛЕНТА С КАТЕГОРИИ */}
            <div className="bg-[#050505] border-t border-gray-900 w-full py-3 hidden md:block">
                <div className="container mx-auto">
                    <ul className="flex justify-center items-center gap-10 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                        <li><Link href="/?category=Action" className="hover:text-white transition hover:underline decoration-blue-600 underline-offset-8">Action</Link></li>
                        <li><Link href="/?category=Comedy" className="hover:text-white transition hover:underline decoration-blue-600 underline-offset-8">Comedy</Link></li>
                        <li><Link href="/?category=Drama" className="hover:text-white transition hover:underline decoration-blue-600 underline-offset-8">Drama</Link></li>
                        <li><Link href="/?category=Horror" className="hover:text-white transition hover:underline decoration-blue-600 underline-offset-8">Horror</Link></li>
                        <li><Link href="/?category=Sci-Fi" className="hover:text-white transition hover:underline decoration-blue-600 underline-offset-8">Sci-Fi</Link></li>
                        <li><Link href="/?category=Animation" className="hover:text-white transition hover:underline decoration-blue-600 underline-offset-8">Animation</Link></li>

                        <li>
                            <Link href="/hardware" className="hover:text-white transition-all italic hover:underline decoration-blue-600 underline-offset-8">
                                Техника
                            </Link>
                        </li>

                        <li>
                            <Link href="/merch" className="hover:text-white transition-all italic hover:underline decoration-blue-600 underline-offset-8">
                                Фен Артикули
                            </Link>
                        </li>

                        <li>
                            <Link href="/store" className="bg-blue-600/10 text-blue-500 px-3 py-1 border border-blue-600/20 hover:bg-blue-600 hover:text-white transition duration-300 italic">
                                Магазин
                            </Link>
                        </li>
                    </ul>
                </div>
            </div>
        </header>
    );
}

export default function Navbar() {
    return (
        <Suspense fallback={<header className="bg-black h-[80px] md:h-[120px] w-full border-b border-gray-800" />}>
            <NavbarContent />
        </Suspense>
    );
}
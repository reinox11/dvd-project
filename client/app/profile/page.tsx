'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import InteractiveCard from '@/components/InteractiveCard';

// --- 📋 ИНТЕРФЕЙСИ: Дефинират структурата на обектите, които идват от базата данни ---
interface User {
    name: string;
    email: string;
    role?: string;
}

interface Order {
    id: number;
    created_at: string;
    total_price: string;
    shipping_method: string;
}

interface LibraryItem {
    id: number;
    rental_id: number;
    title: string;
    purchase_type: 'buy' | 'rent';
    status: 'active' | 'return_pending' | 'returned' | 'rejected' | 'reject' | 'completed';
    deposit_amount: string;
    purchased_at: string;
    format?: 'DVD' | 'VHS';
    return_reason?: string;
}

interface PaymentMethod {
    id: number;
    card_holder: string;
    last_four: string;
    card_brand: string;
}

interface PendingReturn {
    rental_id: number;
    user_email: string;
    status: string;
    return_image_url: string;
    format: string;
    return_date: string;
    title: string;
    product_image: string;
}

interface WishlistItem {
    id: number;
    title: string;
    image_url?: string;
}

export default function ProfilePage() {
    const router = useRouter();
    const [mounted, setMounted] = useState(false);

    // --- State за основни данни ---
    const [orderCount, setOrderCount] = useState(0);
    const [wishlistCount, setWishlistCount] = useState(0);
    const [library, setLibrary] = useState<LibraryItem[]>([]);
    const [payments, setPayments] = useState<PaymentMethod[]>([]);
    const [showCardForm, setShowCardForm] = useState(false);

    // --- State за списъци (показват се в модали) ---
    const [orders, setOrders] = useState<Order[]>([]);
    const [showOrdersModal, setShowOrdersModal] = useState(false);
    const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
    const [showWishlistModal, setShowWishlistModal] = useState(false);

    // --- State за симулация на изтегляне (Download) ---
    const [downloadingMovie, setDownloadingMovie] = useState<string | null>(null);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [downloadSpeed, setDownloadSpeed] = useState("0 MB/s");
    const [downloadedMovies, setDownloadedMovies] = useState<number[]>([]); // Следи ID-тата на изтеглените
    const [hiddenItems, setHiddenItems] = useState<string[]>([]); // Следи скритите от потребителя елементи

    // --- State за връщане на наети касетки/дискове ---
    const [uploadingRentalId, setUploadingRentalId] = useState<number | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

    // --- State за Админ Функции ---
    const [showAdminModal, setShowAdminModal] = useState(false);
    const [pendingReturns, setPendingReturns] = useState<PendingReturn[]>([]);

    // --- Универсален Модал за известия и потвърждения ---
    const [customModal, setCustomModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'info', // 'info' или 'confirm'
        onConfirm: () => { }
    });

    // Помощна функция за показване на алерти
    const showAlert = (title: string, message: string) => {
        setCustomModal({ isOpen: true, title, message, type: 'info', onConfirm: () => setCustomModal(prev => ({ ...prev, isOpen: false })) });
    };

    // Помощна функция за потвърждение (Confirm)
    const showConfirm = (title: string, message: string, onConfirmCallback: () => void) => {
        setCustomModal({
            isOpen: true,
            title,
            message,
            type: 'confirm',
            onConfirm: () => {
                setCustomModal(prev => ({ ...prev, isOpen: false }));
                onConfirmCallback();
            }
        });
    };

    // Инициализация на потребителя от localStorage
    const [user] = useState<User | null>(() => {
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('user');
            if (stored) {
                try { return JSON.parse(stored); } catch { return null; }
            }
        }
        return null;
    });

    // --- API: Основно зареждане на профилни данни ---
    const loadProfileData = useCallback(async () => {
        if (!user?.email) return;
        try {
            const [libRes, orderRes, wishRes, payRes] = await Promise.all([
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/library/${user.email}`),
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/orders/count/${user.email}`),
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/wishlist/count/${user.email}`),
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments/methods/${user.email}`)
            ]);

            if (libRes.ok) setLibrary(await libRes.json());
            if (orderRes.ok) setOrderCount((await orderRes.json()).count || 0);
            if (wishRes.ok) setWishlistCount((await wishRes.json()).count || 0);
            if (payRes.ok) setPayments(await payRes.json());
        } catch (err) { console.error("Грешка при зареждане на данни:", err); }
    }, [user]);

    // Зареждане на подробен списък с поръчки
    const fetchOrdersList = async () => {
        if (!user?.email) return;
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/orders/list/${user.email}`);
            if (res.ok) {
                setOrders(await res.json());
                setShowOrdersModal(true);
            }
        } catch (err) { console.error(err); }
    };

    // Зареждане на любими филми
    const fetchWishlistItems = async () => {
        if (!user?.email) return;
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/wishlist/${user.email}`);
            if (res.ok) {
                setWishlistItems(await res.json());
                setShowWishlistModal(true);
            }
        } catch (err) {
            console.error("Грешка при зареждане на любими:", err);
        }
    };

    // АДМИН: Зареждане на чакащи заявки за връщане
    const loadPendingReturns = async () => {
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/pending-returns`);
            if (res.ok) setPendingReturns(await res.json());
        } catch (err) {
            console.error("Грешка:", err);
        }
    };

    // АДМИН: Одобряване или отхвърляне на заявка за връщане
    const handleAdminProcess = async (rentalId: number, action: 'approve' | 'reject') => {
        let reason = "";
        if (action === 'reject') {
            const inputReason = window.prompt("Моля, въведете причина за отказване:");
            if (inputReason === null) return;
            reason = inputReason;
        }

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/process-return-request/${rentalId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, reason })
            });
            if (res.ok) {
                showAlert("УСПЕХ!", action === 'approve' ? "Заявката е одобрена." : "Заявката е отхвърлена.");
                loadPendingReturns();
                loadProfileData();
            } else {
                showAlert("ГРЕШКА", "Възникна проблем.");
            }
        } catch (err) {
            console.error(err);
        }
    };

    // Първоначален ефект при зареждане на страницата
    useEffect(() => {
        const timer = setTimeout(() => {
            setMounted(true);
            if (!user) router.push('/login'); // Защита: ако няма потребител, прати го на логин
            else loadProfileData();

            // Зареждане на локални настройки от браузъра
            try {
                const storedDownloads = JSON.parse(localStorage.getItem('downloadedMovies') || '[]');
                const storedHidden = JSON.parse(localStorage.getItem('hiddenItems') || '[]');
                setDownloadedMovies(Array.isArray(storedDownloads) ? storedDownloads : []);
                setHiddenItems(Array.isArray(storedHidden) ? storedHidden : []);
            } catch (e) {
                setDownloadedMovies([]);
                setHiddenItems([]);
            }

        }, 10);

        // Слушатели за промени в други части на приложението
        window.addEventListener('wishlistUpdate', loadProfileData);
        window.addEventListener('storage', loadProfileData);

        return () => {
            clearTimeout(timer);
            window.removeEventListener('wishlistUpdate', loadProfileData);
            window.removeEventListener('storage', loadProfileData);
        };
    }, [user, router, loadProfileData]);

    const handleCardSuccess = () => {
        setShowCardForm(false);
        loadProfileData();
    };

    const handleDeleteCard = (cardId: number) => {
        showConfirm("ИЗТРИВАНЕ", "Сигурни ли сте, че премахвате картата?", async () => {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments/${cardId}`, { method: 'DELETE' });
                if (res.ok) loadProfileData();
            } catch (err) { console.error(err); }
        });
    };

    // Изчислява кога трябва да се върне наетия филм (7 дни след покупка)
    const getReturnDate = (purchaseDate: string) => {
        const date = new Date(purchaseDate);
        date.setDate(date.getDate() + 7);
        return date.toLocaleDateString('bg-BG');
    };

    // --- Логика: Симулация на изтегляне на филм ---
    const startDownload = (item: LibraryItem) => {
        if (downloadedMovies.includes(item.rental_id)) {
            showAlert("ВНИМАНИЕ", "Филмът вече е изтеглен.");
            return;
        }

        if (!item.title) return;
        const isMatrix = item.title.toLowerCase().includes("matrix");

        setDownloadingMovie(item.title);
        setDownloadProgress(0);

        // Великденско яйце (Easter Egg) за филма Matrix
        if (isMatrix) {
            const interval = setInterval(() => {
                setDownloadProgress((prev) => {
                    if (prev >= 100) {
                        clearInterval(interval);
                        setTimeout(() => {
                            setDownloadingMovie(null);
                            // Истинско изтегляне на файл от папката public
                            const link = document.createElement('a');
                            link.href = '/matrix_trailer.mp4';
                            link.setAttribute('download', 'The_Matrix_Movie.mp4');
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);

                            const newDownloadedList = [...downloadedMovies, item.rental_id];
                            setDownloadedMovies(newDownloadedList);
                            localStorage.setItem('downloadedMovies', JSON.stringify(newDownloadedList));
                        }, 500);
                        return 100;
                    }
                    setDownloadSpeed(`${(Math.random() * 50 + 40).toFixed(1)} MB/s`);
                    return prev + 15;
                });
            }, 200);
            return;
        }

        // Стандартна симулация за други филми
        const interval = setInterval(() => {
            setDownloadProgress((prev) => {
                if (prev >= 100) {
                    clearInterval(interval);
                    setTimeout(() => {
                        setDownloadingMovie(null);
                        const newDownloadedList = [...downloadedMovies, item.rental_id];
                        setDownloadedMovies(newDownloadedList);
                        localStorage.setItem('downloadedMovies', JSON.stringify(newDownloadedList));
                    }, 1500);
                    return 100;
                }
                setDownloadSpeed(`${(Math.random() * 25 + 20).toFixed(1)} MB/s`);
                return prev + Math.random() * 8;
            });
        }, 400);
    };

    // Функция за скриване на елементи (запазва се в localStorage)
    const hideItem = (itemKey: string, itemName: string) => {
        showConfirm("СКРИВАНЕ", `Скриване на ${itemName} от списъка?`, () => {
            const newHiddenList = [...hiddenItems, itemKey];
            setHiddenItems(newHiddenList);
            localStorage.setItem('hiddenItems', JSON.stringify(newHiddenList));
        });
    };

    // Потребителска заявка за връщане на нает физически продукт
    const handleRequestReturn = async (rentalId: number) => {
        if (!selectedFile) {
            showAlert("ГРЕШКА", "Прикачете снимка (касетка/диск).");
            return;
        }

        setIsSubmittingReturn(true);
        const formData = new FormData();
        formData.append('return_image', selectedFile);

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/library/return/${rentalId}`, {
                method: 'POST',
                body: formData,
            });
            if (res.ok) {
                showAlert("УСПЕХ!", "Изпратено за одобрение.");
                setUploadingRentalId(null);
                setSelectedFile(null);
                loadProfileData();
            } else {
                showAlert("ГРЕШКА", "Проблем при пращане.");
            }
        } catch (err) {
            console.error(err);
            showAlert("ГРЕШКА", "Мрежова грешка.");
        } finally {
            setIsSubmittingReturn(false);
        }
    };

    // Логика за прибиране на депозита след одобрено връщане
    const handleClaimDeposit = async (rentalId: number, amount: string) => {
        showConfirm("ВЪЗСТАНОВЯВАНЕ", `Възстановяване на ${amount} EUR?`, async () => {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/library/claim-deposit/${rentalId}`, {
                    method: 'POST',
                });
                if (res.ok) {
                    showAlert("УСПЕХ!", `Депозитът от ${amount} EUR е възстановен.`);
                    loadProfileData();
                } else {
                    showAlert("ГРЕШКА", "Грешка при възстановяването.");
                }
            } catch (err) {
                console.error(err);
                showAlert("ГРЕШКА", "Мрежова грешка.");
            }
        });
    };

    // --- Филтриране на списъците за показване в интерфейса ---
    if (!mounted || !user) return <div className="min-h-screen bg-[#0a0a0a]" />;

    // Филтрира дигиталните копия, които не са скрити
    const activeDigitalMovies = library.filter(i => {
        const type = (i.purchase_type || '').toString().trim().toLowerCase();
        const isBuy = type !== 'rent';
        const isRent = type === 'rent';
        const status = (i.status || '').toString().trim().toLowerCase();

        if (isBuy) return !hiddenItems.includes(`buy-${i.rental_id}`);
        if (isRent && status !== 'completed') return !hiddenItems.includes(`rent-${i.rental_id}`);
        return false;
    });

    // Филтрира активните наеми
    const activeRentals = library.filter(i => {
        const type = (i.purchase_type || '').toString().trim().toLowerCase();
        const isRent = type === 'rent';
        const isNotHidden = !hiddenItems.includes(`rent-${i.rental_id}`);
        return isRent && isNotHidden;
    });

    // Филтрира поръчките
    const activeOrders = orders.filter(o => !hiddenItems.includes(`order-${o.id}`));

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 px-6 font-sans relative selection:bg-blue-600">
            <div className="max-w-5xl mx-auto">

                {/* --- ХЕДЪР --- */}
                <div className="border-l-4 border-blue-600 pl-6 mb-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <h1 className="text-5xl font-black uppercase tracking-tighter italic leading-none">ПРОФИЛ</h1>
                    <div className="flex gap-4 items-center">
                        {/* Бутон за изчистване на скритите елементи */}
                        {hiddenItems.length > 0 && (
                            <button
                                onClick={() => {
                                    setHiddenItems([]);
                                    localStorage.removeItem('hiddenItems');
                                }}
                                className="text-[10px] font-black uppercase tracking-widest text-gray-500 hover:text-white transition-colors border border-gray-500/30 hover:border-white px-3 py-1"
                            >
                                [ ПОКАЖИ СКРИТИТЕ ]
                            </button>
                        )}
                        <button onClick={() => { localStorage.removeItem('user'); window.location.href = "/login"; }} className="text-[10px] font-black uppercase tracking-widest text-red-500 hover:text-white transition-colors">
                            [ ИЗХОД ]
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                    {/* --- ЛЯВА СЕКЦИЯ: ПОТРЕБИТЕЛСКО ИНФО --- */}
                    <div className="bg-[#111] border border-white/5 p-8 shadow-2xl text-center flex flex-col items-center h-fit">
                        <div className="w-20 h-20 bg-blue-600 flex items-center justify-center rounded-full mb-6 mx-auto font-black text-3xl shadow-[0_0_30px_rgba(37,99,235,0.3)]">
                            {user.name.charAt(0).toUpperCase()}
                        </div>
                        <h2 className="text-xl font-bold uppercase tracking-tight mb-1 italic">{user.name}</h2>
                        <p className="text-gray-500 text-sm mb-6 uppercase tracking-widest">{user.email}</p>
                        <span className="bg-blue-600/10 text-[10px] px-3 py-1.5 rounded-full font-bold text-blue-500 border border-blue-500/20 uppercase tracking-widest">
                            {user.role || 'USER'}
                        </span>

                        {/* Бутон, видим само за администратори */}
                        {user.role === 'admin' && (
                            <button
                                onClick={() => {
                                    loadPendingReturns();
                                    setShowAdminModal(true);
                                }}
                                className="mt-6 w-full bg-red-600/20 hover:bg-red-600 border border-red-600/50 text-red-500 hover:text-white py-3 text-[10px] font-black uppercase tracking-widest transition-all"
                            >
                                ЗАЯВКИ ЗА ВРЪЩАНЕ
                            </button>
                        )}
                    </div>

                    {/* --- ДЯСНА СЕКЦИЯ: СТАТИСТИКА И КАРТИ --- */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Броячи за поръчки и любими */}
                        <div className="grid grid-cols-2 gap-4">
                            <div onClick={fetchOrdersList} className="p-6 bg-[#111] border border-white/5 hover:border-blue-500/50 transition duration-300 cursor-pointer group">
                                <p className="text-4xl font-black text-blue-500 group-hover:scale-105 transition-transform">
                                    {orders.length > 0 ? activeOrders.length : orderCount}
                                </p>
                                <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mt-2">ПОРЪЧКИ (НАТИСНИ)</p>
                            </div>

                            <div onClick={fetchWishlistItems} className="p-6 bg-[#111] border border-white/5 hover:border-red-500/50 transition duration-300 cursor-pointer group">
                                <p className="text-4xl font-black text-red-500 group-hover:scale-105 transition-transform">{wishlistCount}</p>
                                <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mt-2">В ЛЮБИМИ (НАТИСНИ)</p>
                            </div>
                        </div>

                        {/* Управление на банкови карти */}
                        <div className="bg-[#111] border border-white/5 p-8">
                            <h3 className="text-xs font-black uppercase mb-6 tracking-[0.3em] text-blue-500 italic">МЕТОДИ ЗА ПЛАЩАНЕ</h3>
                            {!showCardForm ? (
                                <div className="space-y-4">
                                    {payments.length > 0 ? (
                                        payments.map((method, idx) => (
                                            <div key={`card-${method.id}-${idx}`} className="p-4 bg-white/5 border border-white/10 flex items-center justify-between group hover:border-blue-600/30 transition">
                                                <div className="flex items-center gap-4">
                                                    <div className="bg-blue-600 px-2 py-1 rounded-sm text-[8px] font-black uppercase tracking-tighter"> {method.card_brand} </div>
                                                    <p className="font-mono text-sm tracking-widest italic">**** {method.last_four}</p>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                    <p className="text-[9px] text-gray-600 font-bold uppercase">{method.card_holder}</p>
                                                    <button onClick={() => handleDeleteCard(method.id)} className="opacity-0 group-hover:opacity-100 text-red-500 text-[9px] font-black uppercase transition-all hover:underline"> [ ИЗТРИЙ ] </button>
                                                </div>
                                            </div>
                                        ))
                                    ) : (<p className="text-[10px] text-gray-600 uppercase font-bold italic mb-4">НЯМА ДОБАВЕНИ КАРТИ.</p>)}
                                    <button onClick={() => setShowCardForm(true)} className="w-full border border-blue-600/30 hover:bg-blue-600 transition-all py-4 text-[9px] font-black uppercase tracking-widest text-white active:scale-95"> + ДОБАВИ КАРТА </button>
                                </div>
                            ) : (<InteractiveCard submitText="ЗАПАЗИ КАРТАТА" onCancel={() => setShowCardForm(false)} onSuccess={handleCardSuccess} />)}
                        </div>

                        {/* Дигитална библиотека (Download секция) */}
                        <div className="bg-[#111] border border-white/5 p-8">
                            <h3 className="text-xs font-black uppercase mb-6 tracking-[0.3em] text-gray-500 italic">ДИГИТАЛНА БИБЛИОТЕКА (Digital Edition)</h3>
                            <div className="space-y-4">
                                {activeDigitalMovies.length > 0 ? (
                                    activeDigitalMovies.map((item, idx) => {
                                        const isDownloaded = downloadedMovies.includes(item.rental_id);
                                        const isRent = (item.purchase_type || '').toString().trim().toLowerCase() === 'rent';
                                        const itemKey = isRent ? `rent-${item.rental_id}` : `buy-${item.rental_id}`;

                                        return (
                                            <div key={`${itemKey}-${idx}`} className="p-4 bg-white/5 border border-white/5 flex items-center justify-between group hover:border-blue-500/30 transition">
                                                <span className={`font-bold uppercase tracking-tight text-sm italic flex items-center gap-2 ${isDownloaded ? 'text-gray-500 line-through' : 'text-white'}`}>
                                                    {item.title}
                                                    {/* Показване на формата (DVD/VHS) */}
                                                    {item.format && (
                                                        <span className={`text-[8px] px-1.5 py-0.5 font-black not-italic uppercase rounded ${item.format === 'DVD' ? 'bg-blue-500 text-white' : 'bg-yellow-500 text-black'}`}>
                                                            {item.format}
                                                        </span>
                                                    )}
                                                    {isRent && (
                                                        <span className="text-[8px] px-1.5 py-0.5 font-black not-italic uppercase rounded bg-red-600/20 text-red-500 border border-red-500/30">
                                                            НАЕМ
                                                        </span>
                                                    )}
                                                </span>

                                                {isDownloaded ? (
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[9px] font-black uppercase text-red-500 border border-red-500/30 px-3 py-1 bg-red-500/10 hidden sm:inline-block">ИЗТЕГЛЕН</span>
                                                        <button onClick={() => hideItem(itemKey, `"${item.title}"`)} className="text-gray-500 hover:text-red-500 transition-colors p-2" title="Скрий">
                                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button onClick={() => startDownload(item)} className="bg-blue-600 hover:bg-white hover:text-black transition-all px-6 py-2 text-[9px] font-black uppercase tracking-widest">
                                                        ИЗТЕГЛИ
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })
                                ) : <p className="text-[10px] text-gray-600 uppercase font-bold italic">НЯМАТЕ ФИЛМИ ТУК.</p>}
                            </div>
                        </div>

                        {/* Физически наеми и логика за връщане */}
                        <div className="bg-[#111] border border-white/5 p-8">
                            <h3 className="text-xs font-black uppercase mb-6 tracking-[0.3em] text-red-600 italic">ФИЗИЧЕСКИ НАЕМИ (DVD И КАСЕТКИ)</h3>
                            <div className="space-y-4">
                                {activeRentals.length > 0 ? (
                                    activeRentals.map((item, idx) => {
                                        const itemStatus = (item.status || '').toString().trim().toLowerCase();
                                        const isRejected = itemStatus === 'rejected' || itemStatus === 'reject';

                                        return (
                                            <div key={`rent-${item.rental_id}-${idx}`} className="p-4 bg-white/5 border border-white/5 flex flex-col gap-4 group hover:border-red-600/30 transition">

                                                <div className="flex justify-between items-center">
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <p className={`font-bold uppercase tracking-tight text-sm italic ${item.status === 'completed' ? 'line-through text-gray-600' : 'text-white'}`}>
                                                                {item.title}
                                                            </p>
                                                            {item.format && (
                                                                <span className={`text-[8px] px-1.5 py-0.5 font-black uppercase rounded ${item.status === 'completed' ? 'bg-gray-800 text-gray-500' : item.format === 'DVD' ? 'bg-blue-500 text-white' : 'bg-yellow-500 text-black'}`}>
                                                                    {item.format}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {(item.status === 'active' || isRejected) && (
                                                            <>
                                                                <p className="text-[9px] text-red-500 uppercase font-black mt-2">КРАЕН СРОК ЗА ВРЪЩАНЕ: {getReturnDate(item.purchased_at)} </p>
                                                                <p className="text-[8px] text-gray-500 uppercase font-bold mt-1">ДЕПОЗИТ: {item.deposit_amount} EUR.</p>
                                                            </>
                                                        )}
                                                    </div>

                                                    {/* Логика на бутоните за състояние на наема */}
                                                    {item.status === 'active' ? (
                                                        <button
                                                            onClick={() => {
                                                                setUploadingRentalId(item.rental_id);
                                                                setSelectedFile(null);
                                                            }}
                                                            className="bg-red-600 hover:bg-white hover:text-black border border-red-600 px-4 py-2 text-[9px] font-black uppercase transition-all"
                                                        >
                                                            ВЪРНИ ПРОДУКТА
                                                        </button>
                                                    ) : isRejected ? (
                                                        <div className="flex flex-col items-end gap-2">
                                                            <div className="flex gap-2">
                                                                <button
                                                                    onClick={() => showAlert("ПРИЧИНА ЗА ОТКАЗ", item.return_reason || "Администраторът не е посочил конкретна причина.")}
                                                                    className="text-[9px] font-black uppercase text-red-500 border border-red-500/50 px-3 py-2 bg-red-500/10 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                                                                >
                                                                    ОТХВЪРЛЕНО (ВИЖ ПРИЧИНАТА)
                                                                </button>
                                                                <button
                                                                    onClick={() => {
                                                                        setUploadingRentalId(item.rental_id);
                                                                        setSelectedFile(null);
                                                                    }}
                                                                    className="bg-red-600 hover:bg-white hover:text-black border border-red-600 px-4 py-2 text-[9px] font-black uppercase transition-all"
                                                                >
                                                                    ОПИТАЙ ПАК
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : item.status === 'returned' ? (
                                                        <div className="flex items-center gap-3">
                                                            <button
                                                                onClick={() => handleClaimDeposit(item.rental_id, item.deposit_amount)}
                                                                className="bg-green-600 hover:bg-white hover:text-black border border-green-600 px-4 py-2 text-[9px] font-black uppercase transition-all animate-pulse hover:animate-none"
                                                            >
                                                                ВЗЕМИ ДЕПОЗИТ ({item.deposit_amount} EUR)
                                                            </button>
                                                        </div>
                                                    ) : item.status === 'completed' ? (
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[9px] font-black uppercase italic text-gray-600 border border-gray-800 px-2 py-1">
                                                                ВЪРНАТ / ПРИКЛЮЧЕН
                                                            </span>
                                                            <button
                                                                onClick={() => hideItem(`rent-${item.rental_id}`, `Филма "${item.title}"`)}
                                                                className="text-gray-500 hover:text-red-500 transition-colors p-2"
                                                                title="Скрий"
                                                            >
                                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[9px] font-black uppercase italic text-yellow-500 animate-pulse">
                                                            ОЧАКВА ПРЕГЛЕД...
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Секция за прикачване на снимка при връщане */}
                                                {uploadingRentalId === item.rental_id && (
                                                    <div className="mt-2 p-4 border-t border-white/10 bg-black/20 space-y-3">
                                                        <p className="text-[10px] uppercase font-bold text-gray-400">Прикачи снимка:</p>
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                                            className="w-full text-[10px] text-gray-500 file:mr-4 file:py-1 file:px-4 file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-white/10 file:text-white hover:file:bg-white/20 cursor-pointer"
                                                        />
                                                        <div className="flex gap-2 pt-2">
                                                            <button
                                                                disabled={isSubmittingReturn}
                                                                onClick={() => handleRequestReturn(item.rental_id)}
                                                                className="flex-1 bg-green-600 hover:bg-green-500 text-white py-2 text-[9px] font-black uppercase transition-colors disabled:opacity-50"
                                                            >
                                                                {isSubmittingReturn ? "Изпращане..." : "ИЗПРАТИ"}
                                                            </button>
                                                            <button
                                                                onClick={() => { setUploadingRentalId(null); setSelectedFile(null); }}
                                                                className="px-4 py-2 border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 text-[9px] font-black uppercase transition-colors"
                                                            >
                                                                ОТКАЗ
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                ) : <p className="text-[10px] text-gray-600 uppercase font-bold italic">НЯМАТЕ АКТИВНИ НАЕМИ.</p>}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- МОДАЛИ (Pop-ups) --- */}

            {/* Модал за Админа: Списък със снимки за одобрение на връщане */}
            {showAdminModal && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/95 backdrop-blur-md p-6">
                    <div className="bg-[#111] border border-red-600/50 p-10 max-w-4xl w-full shadow-[0_0_100px_rgba(220,38,38,0.1)] overflow-y-auto max-h-[85vh]">
                        <div className="flex justify-between items-center mb-10">
                            <h2 className="text-3xl font-black uppercase italic tracking-tighter text-red-500">ЗАЯВКИ ЗА ВРЪЩАНЕ</h2>
                            <button onClick={() => setShowAdminModal(false)} className="text-gray-500 hover:text-white transition-colors text-xs font-black uppercase tracking-widest">[ ЗАТВОРИ ]</button>
                        </div>

                        <div className="space-y-6">
                            {pendingReturns.length > 0 ? pendingReturns.map((pr, idx) => (
                                <div key={idx} className="p-4 bg-white/5 border border-white/10 flex flex-col sm:flex-row gap-6 hover:border-red-600/30 transition-colors">
                                    <img
                                        src={`${process.env.NEXT_PUBLIC_API_URL}/uploads/rentals/${pr.return_image_url}`}
                                        alt="Снимка от потребител"
                                        className="w-full sm:w-56 h-36 object-cover border border-white/20"
                                        onError={(e) => { e.currentTarget.src = 'https://via.placeholder.com/300x200?text=NO+IMAGE' }}
                                    />
                                    <div className="flex-1 flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-center gap-3 mb-2">
                                                <h3 className="text-xl font-black uppercase italic text-white">{pr.title}</h3>
                                                <span className={`text-[9px] px-2 py-1 font-black uppercase rounded ${pr.format === 'DVD' ? 'bg-blue-600' : 'bg-yellow-500 text-black'}`}>{pr.format}</span>
                                            </div>
                                            <p className="text-xs text-gray-400 font-bold tracking-widest uppercase mb-1">ОТ: <span className="text-white">{pr.user_email}</span></p>
                                            <p className="text-xs text-gray-400 font-bold tracking-widest uppercase">ДАТА: <span className="text-white">{new Date(pr.return_date).toLocaleString('bg-BG')}</span></p>
                                        </div>
                                        <div className="flex gap-4 mt-4">
                                            <button onClick={() => handleAdminProcess(pr.rental_id, 'approve')} className="flex-1 bg-green-600 hover:bg-green-500 text-white py-2 text-[10px] font-black uppercase transition-colors">ОДОБРИ</button>
                                            <button onClick={() => handleAdminProcess(pr.rental_id, 'reject')} className="flex-1 bg-red-600 hover:bg-red-500 text-white py-2 text-[10px] font-black uppercase transition-colors">ОТХВЪРЛИ</button>
                                        </div>
                                    </div>
                                </div>
                            )) : (
                                <p className="text-sm text-gray-500 uppercase font-bold italic">НЯМА ЧАКАЩИ ЗАЯВКИ.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Модал: История на поръчките */}
            {showOrdersModal && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/95 backdrop-blur-md p-6">
                    <div className="bg-[#111] border border-white/10 p-10 max-w-2xl w-full shadow-[0_0_100px_rgba(37,99,235,0.1)] overflow-y-auto max-h-[85vh]">
                        <div className="flex justify-between items-center mb-10">
                            <h2 className="text-3xl font-black uppercase italic tracking-tighter">МОИТЕ ПОРЪЧКИ</h2>
                            <button onClick={() => setShowOrdersModal(false)} className="text-red-500 hover:text-white transition-colors text-xs font-black uppercase tracking-widest">[ ЗАТВОРИ ]</button>
                        </div>
                        <div className="space-y-6">
                            {activeOrders.length > 0 ? activeOrders.map((order) => (
                                <div key={order.id} className="p-6 bg-white/5 border border-white/5 group hover:border-blue-600/30 transition relative">
                                    {/* Бутон за скриване на поръчката */}
                                    <button
                                        onClick={() => hideItem(`order-${order.id}`, `Поръчка #${order.id}`)}
                                        className="absolute top-4 right-4 text-gray-600 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                    >
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                                    </button>

                                    <div className="flex justify-between items-start mb-4 pr-6">
                                        <div>
                                            <p className="text-blue-500 text-[10px] font-black uppercase tracking-widest">ПОРЪЧКА #{order.id}</p>
                                            <p className="text-gray-500 text-[9px] font-bold uppercase mt-1">{new Date(order.created_at).toLocaleString('bg-BG')}</p>
                                        </div>
                                        <p className="text-2xl font-black italic">{order.total_price} EUR.</p>
                                    </div>
                                    <div className="flex justify-between items-center pt-4 border-t border-white/5">
                                        <p className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">ДОСТАВКА: {order.shipping_method === 'digital' ? 'ДИГИТАЛНО' : 'КУРИЕР'} </p>
                                        <span className="text-[8px] px-2 py-1 bg-blue-600/20 text-blue-400 font-black uppercase rounded">УСПЕШНА</span>
                                    </div>
                                </div>
                            )) : <p className="text-[10px] text-gray-600 uppercase font-bold italic">НЯМАТЕ ПОРЪЧКИ.</p>}
                        </div>
                    </div>
                </div>
            )}

            {/* Модал: Любими филми (Wishlist) */}
            {showWishlistModal && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/95 backdrop-blur-md p-6">
                    <div className="bg-[#111] border border-red-600/20 p-10 max-w-2xl w-full shadow-[0_0_100px_rgba(220,38,38,0.1)] overflow-y-auto max-h-[85vh]">
                        <div className="flex justify-between items-center mb-10">
                            <h2 className="text-3xl font-black uppercase italic tracking-tighter text-red-500">ЛЮБИМИ ФИЛМИ</h2>
                            <button onClick={() => setShowWishlistModal(false)} className="text-red-500 hover:text-white transition-colors text-xs font-black uppercase tracking-widest">[ ЗАТВОРИ ]</button>
                        </div>
                        <div className="space-y-4">
                            {wishlistItems.length > 0 ? (
                                wishlistItems.map((item, idx) => (
                                    <div
                                        key={`wishlist-${item.id}-${idx}`}
                                        onClick={() => {
                                            setShowWishlistModal(false);
                                            router.push(`/movie/${item.id}`);
                                        }}
                                        className="p-6 bg-white/5 border border-white/5 hover:border-red-500/50 transition cursor-pointer group flex items-center justify-between"
                                    >
                                        <span className="font-bold uppercase tracking-tight text-lg italic group-hover:text-red-500 transition-colors">
                                            {item.title}
                                        </span>
                                        <span className="text-[10px] font-black uppercase text-gray-500">
                                            [ ПРЕГЛЕД ]
                                        </span>
                                    </div>
                                ))
                            ) : (
                                <p className="text-[10px] text-gray-600 uppercase font-bold italic">СПИСЪКЪТ Е ПРАЗЕН.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Модал: Лента за прогрес на изтегляне */}
            {downloadingMovie && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md p-6">
                    <div className="bg-[#111] border border-blue-600/30 p-10 max-w-md w-full shadow-[0_0_50px_rgba(37,99,235,0.2)] text-white">
                        <h3 className="text-xs font-black uppercase tracking-[0.3em] text-blue-500 mb-2 italic">Downloading Content</h3>
                        <p className="text-2xl font-black uppercase tracking-tighter italic mb-8">{downloadingMovie}</p>
                        <div className="w-full h-1 bg-white/5 mb-4 overflow-hidden">
                            {/* Визуална прогрес лента */}
                            <div className="h-full bg-blue-600 transition-all duration-300 ease-out" style={{ width: `${downloadProgress}%` }} />
                        </div>
                        <div className="flex justify-between items-end">
                            <p className="text-[9px] text-gray-500 uppercase font-black tracking-widest">{downloadSpeed}</p>
                            <p className="text-4xl font-black italic leading-none">{Math.round(downloadProgress)}%</p>
                        </div>
                    </div>
                </div>
            )}

            {/* УНИВЕРСАЛЕН МОДАЛ ЗА СЪОБЩЕНИЯ (Alert/Confirm) */}
            {customModal.isOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4">
                    <div className="bg-[#111] border border-white/10 p-8 max-w-md w-full shadow-2xl text-center">
                        <h3 className="text-xl font-black uppercase italic tracking-tighter text-blue-500 mb-4">{customModal.title}</h3>
                        <p className="text-sm text-gray-300 mb-8">{customModal.message}</p>

                        <div className="flex gap-4 justify-center">
                            {customModal.type === 'confirm' && (
                                <button
                                    onClick={() => setCustomModal(prev => ({ ...prev, isOpen: false }))}
                                    className="px-6 py-3 border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 text-[10px] font-black uppercase tracking-widest transition-colors"
                                >
                                    ОТКАЗ
                                </button>
                            )}
                            <button
                                onClick={customModal.onConfirm}
                                className="px-8 py-3 bg-blue-600 text-white text-[10px] font-black uppercase tracking-widest hover:bg-white hover:text-black transition-all shadow-lg active:scale-95"
                            >
                                {customModal.type === 'confirm' ? 'ПОТВЪРДИ' : 'ОК'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
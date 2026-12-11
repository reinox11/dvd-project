'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import InteractiveCard from '@/components/InteractiveCard';

// 💰 КОНСТАНТА ЗА ДЕПОЗИТ: Определяме сумата на едно място
const RENTAL_DEPOSIT = 20.00;

// 📍 ДАННИ ЗА ЕКОНТ: Списък с градове и офиси
const econtData: Record<string, { id: number; name: string; address: string }[]> = {
    "София": [
        { id: 101, name: "София - Бизнес Парк", address: "Младост 4, сграда 12" },
        { id: 102, name: "София - Парадайз", address: "бул. Черни връх 100" },
        { id: 103, name: "София - Център", address: "ул. Г. С. Раковски 120" }
    ],
    "Варна": [
        { id: 201, name: "Варна - Автогара", address: "бул. Владислав Варненчик 158" },
        { id: 202, name: "Варна - Левски", address: "ул. Готхолд Ефраим Лесинг 1" },
        { id: 203, name: "Варна - Общинска", address: "ул. Дебър 2" }
    ],
    "Пловдив": [{ id: 301, name: "Пловдив - Център", address: "ул. Гладстон 15" }],
    "Бургас": [{ id: 401, name: "Бургас - Пристанище", address: "ул. Ал. Батенберг 1" }],
    "Русе": [{ id: 501, name: "Русе - Вазраждане", address: "ул. Плиска 52" }],
    "Стара Загора": [{ id: 601, name: "Ст. Загора - Кольо Ганчев", address: "ул. Загоре 2" }]
};

interface PaymentMethod {
    id: number;
    card_holder: string;
    last_four: string;
    card_brand: string;
}

interface CartItem {
    id: number;
    title: string;
    finalPrice?: string;
    price?: string | number;
    priceBuy?: string | number;
    orderType?: 'buy' | 'rent';
    format?: 'DVD' | 'VHS' | string;
}

export default function CheckoutPage() {
    const router = useRouter();

    // СТЕЙТОВЕ ЗА СИСТЕМАТА
    const [mounted, setMounted] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);

    // 🛒 ЗАРЕЖДАНЕ НА КОЛИЧКА
    const [cartItems] = useState<CartItem[]>(() => {
        if (typeof window !== 'undefined') {
            try {
                const stored = localStorage.getItem('cart');
                return stored ? JSON.parse(stored) : [];
            } catch {
                return [];
            }
        }
        return [];
    });

    // 👤 ПОТРЕБИТЕЛ
    const [user] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const stored = localStorage.getItem('user');
                return stored ? JSON.parse(stored) : null;
            } catch {
                return null;
            }
        }
        return null;
    });

    // СТЕЙТОВЕ ЗА ПЛАЩАНЕ И ДОСТАВКА
    const [savedCards, setSavedCards] = useState<PaymentMethod[]>([]);
    const [selectedCardId, setSelectedCardId] = useState<string>('new');
    const [shippingMethod, setShippingMethod] = useState<'pickup' | 'econt'>('pickup');
    const [showMap, setShowMap] = useState(false);
    const [searchCity, setSearchCity] = useState("");
    const [selectedOffice, setSelectedOffice] = useState<{ name: string; address: string } | null>(null);

    const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001").replace(/\/$/, '');

    // 🔄 ФУНКЦИЯ: Извличане на запазени карти
    const fetchPaymentMethods = useCallback(async (email: string) => {
        try {
            const res = await fetch(`${apiBaseUrl}/payments/methods/${encodeURIComponent(email)}`);
            if (res.ok) {
                const data = await res.json();
                setSavedCards(Array.isArray(data) ? data : []);
                if (Array.isArray(data) && data.length > 0) {
                    setSelectedCardId(data[0].id.toString());
                }
            }
        } catch (err) {
            console.error("Грешка при зареждане на карти:", err);
        }
    }, [apiBaseUrl]);

    // 🛡️ ЕФЕКТ: Проверка на сесията
    useEffect(() => {
        if (!user && typeof window !== 'undefined') {
            router.push('/login');
            return;
        }
        const timer = setTimeout(() => {
            if (user?.email) fetchPaymentMethods(user.email);
            setMounted(true);
        }, 10);
        return () => clearTimeout(timer);
    }, [user, router, fetchPaymentMethods]);

    // 💰 КАЛКУЛАЦИЯ НА СУМАТА (Включва депозита)
    const subtotal = cartItems.reduce((acc, item) => {
        const rawPrice = item.finalPrice || item.priceBuy || item.price || "0";
        const basePrice = parseFloat(rawPrice.toString()) || 0;
        const itemPriceWithDeposit = item.orderType === 'rent' ? basePrice + RENTAL_DEPOSIT : basePrice;
        return acc + itemPriceWithDeposit;
    }, 0);

    const shippingPrice = shippingMethod === 'econt' ? 4.50 : 0.00;
    const total = subtotal + shippingPrice;

    // 🚀 ФУНКЦИЯ: Финализиране
    const handleFinalOrder = async () => {
        if (!user || cartItems.length === 0) return;

        if (shippingMethod === 'econt' && !selectedOffice) {
            setShowMap(true);
            alert("Моля, избери офис на Еконт преди да завършиш поръчката.");
            return;
        }

        setIsProcessing(true);

        try {
            const response = await fetch(`${apiBaseUrl}/orders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_email: user.email,
                    total_price: Number(total.toFixed(2)),
                    items_count: cartItems.length,
                    details: cartItems,
                    shipping_method: shippingMethod,
                    shipping_price: shippingPrice,
                    delivery_details: shippingMethod === 'econt'
                        ? `Еконт: ${selectedOffice?.name} - ${selectedOffice?.address}`
                        : 'Взимане от магазин (Варна)'
                })
            });

            if (response.ok) {
                localStorage.removeItem('cart');
                window.dispatchEvent(new Event('storage'));

                setIsProcessing(false);
                setIsSuccess(true);

                setTimeout(() => {
                    router.push('/profile?order=success');
                }, 3000);
            } else {
                const errorText = await response.text().catch(() => '');
                console.error("Грешка от сървъра при поръчка:", response.status, errorText);
                setIsProcessing(false);
                alert("Възникна проблем при финализиране на поръчката.");
            }
        } catch (err) {
            console.error("Мрежова грешка при финализиране на поръчката:", err);
            setIsProcessing(false);
            alert("Възникна проблем при финализиране на поръчката.");
        }
    };

    if (!mounted || !user) return <div className="min-h-screen bg-[#0a0a0a]" />;

    const filteredCities = Object.keys(econtData).filter(city =>
        city.toLowerCase().includes(searchCity.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 md:pt-32 pb-20 px-4 md:px-6 font-sans">
            <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 md:gap-16">

                {/* --- ЛЯВА КОЛОНА --- */}
                <div className="space-y-8 md:space-y-12">
                    <div className="border-l-4 border-blue-600 pl-4 md:pl-6">
                        <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tighter italic leading-none text-blue-600">Checkout</h1>
                    </div>

                    {/* ДОСТАВКА */}
                    <section className="bg-[#111] p-6 md:p-8 border border-white/5 space-y-6 shadow-2xl">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-500 italic">● 01. Доставка</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div
                                onClick={() => setShippingMethod('pickup')}
                                className={`p-4 border cursor-pointer transition-all ${shippingMethod === 'pickup' ? 'border-blue-600 bg-blue-600/5' : 'border-white/10 bg-white/5'}`}
                            >
                                <p className="font-bold text-xs md:text-sm uppercase italic leading-tight">Взимане от място</p>
                                <p className="text-[9px] text-gray-500 italic mt-1">гр. Варна, ул. `Преслав 1`</p>
                            </div>
                            <div
                                onClick={() => setShippingMethod('econt')}
                                className={`p-4 border cursor-pointer transition-all ${shippingMethod === 'econt' ? 'border-blue-600 bg-blue-600/5' : 'border-white/10 bg-white/5'}`}
                            >
                                <p className="font-bold text-xs md:text-sm uppercase italic leading-tight">Еконт Експрес</p>
                                <p className="text-[9px] text-gray-500 italic mt-1">Офис / Адрес ● 4.50 EUR.</p>
                            </div>
                        </div>

                        {shippingMethod === 'econt' && (
                            <div className="pt-4 border-t border-white/5">
                                {selectedOffice ? (
                                    <div className="p-4 bg-blue-600/10 border border-blue-600 flex justify-between items-center gap-4">
                                        <div>
                                            <p className="text-[8px] font-black text-blue-500 uppercase">Избран офис:</p>
                                            <p className="text-[11px] font-bold uppercase italic leading-tight">{selectedOffice.name}</p>
                                            <p className="text-[9px] text-gray-400 mt-0.5">{selectedOffice.address}</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setShowMap(true)}
                                            className="text-[10px] font-black underline uppercase text-gray-500 hover:text-white transition shrink-0"
                                        >
                                            Промяна
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setShowMap(true)}
                                        className="w-full py-4 border-2 border-dashed border-white/20 hover:border-blue-600 text-[10px] font-black uppercase tracking-widest transition-all italic text-gray-500 hover:text-white"
                                    >
                                        📍 ИЗБЕРИ ОФИС НА ЕКОНТ
                                    </button>
                                )}
                            </div>
                        )}
                    </section>

                    {/* ПЛАЩАНЕ */}
                    <section className="bg-[#111] p-6 md:p-8 border border-white/5 space-y-6 shadow-2xl">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-500 italic">● 02. Плащане</h3>
                        <div className="space-y-3">
                            {savedCards.map(card => (
                                <div
                                    key={card.id}
                                    onClick={() => setSelectedCardId(card.id.toString())}
                                    className={`p-4 border cursor-pointer flex items-center justify-between transition-all ${selectedCardId === card.id.toString() ? 'border-blue-600 bg-blue-600/5' : 'border-white/10 bg-white/5'}`}
                                >
                                    <div className="flex items-center gap-4 italic font-bold text-[11px] uppercase">
                                        <span className="bg-blue-600 px-2 py-1 text-[8px] rounded-sm">{card.card_brand}</span>
                                        **** {card.last_four}
                                    </div>
                                    <div className={`w-3 h-3 rounded-full border ${selectedCardId === card.id.toString() ? 'bg-blue-600 border-blue-600 shadow-lg shadow-blue-500/50' : 'border-white/20'}`} />
                                </div>
                            ))}
                            <div
                                onClick={() => setSelectedCardId('new')}
                                className={`p-4 border cursor-pointer text-[10px] uppercase font-black transition-all ${selectedCardId === 'new' ? 'border-blue-600 bg-blue-600/5' : 'border-white/10 bg-white/5'}`}
                            >
                                + ИЗПОЛЗВАЙ НОВА КАРТА
                            </div>
                        </div>

                        {selectedCardId === 'new' && (
                            <div className="pt-4 animate-in slide-in-from-top-2 duration-500">
                                <InteractiveCard
                                    submitText="ПЛАТИ"
                                    onCancel={() => {
                                        if (savedCards.length > 0) setSelectedCardId(savedCards[0].id.toString());
                                        else setShippingMethod('pickup');
                                    }}
                                    onSuccess={handleFinalOrder}
                                />
                            </div>
                        )}
                    </section>
                </div>

                {/* --- 📊 ДЯСНА КОЛОНА: ОБОБЩЕНИЕ --- */}
                <div className="lg:sticky lg:top-32 h-fit bg-[#111] border border-white/5 p-6 md:p-10 shadow-2xl relative overflow-hidden">

                    {isProcessing && (
                        <div className="absolute inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center text-center p-6">
                            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-6" />
                            <p className="text-blue-500 font-black uppercase text-[10px] animate-pulse tracking-[0.3em]">ОБРАБОТКА НА ТРАНЗАКЦИЯТА...</p>
                        </div>
                    )}

                    <h3 className="text-xl md:text-2xl font-black uppercase mb-6 md:mb-8 border-b border-white/5 pb-4 italic text-gray-400">Сметка</h3>

                    <div className="space-y-6 mb-8">
                        {cartItems.map((item, idx) => {
                            const rawPrice = item.finalPrice || item.priceBuy || item.price || "0";
                            const base = parseFloat(rawPrice.toString()) || 0;
                            const itemTotal = item.orderType === 'rent' ? base + RENTAL_DEPOSIT : base;

                            return (
                                <div key={`${item.id}-${idx}`} className="flex flex-col gap-2 border-b border-white/5 pb-4">
                                    <div className="flex justify-between items-start text-sm md:text-base italic text-white uppercase font-black leading-tight">
                                        <div className="flex flex-col gap-2 mr-4 max-w-[70%]">
                                            <span className="truncate">{item.title}</span>

                                            {item.format && (
                                                <span className={`w-fit text-[9px] px-2 py-0.5 tracking-wider font-bold not-italic rounded-sm ${item.format.toUpperCase() === 'VHS'
                                                    ? 'bg-red-600 text-white'
                                                    : 'bg-blue-600 text-white'
                                                    }`}>
                                                    {item.format.toUpperCase() === 'VHS' ? 'ANALOG TAPE' : 'DIGITAL DISK'}
                                                </span>
                                            )}
                                        </div>

                                        <span className="shrink-0">{itemTotal.toFixed(2)} EUR.</span>
                                    </div>

                                    {item.orderType === 'rent' && (
                                        <p className="text-[10px] md:text-xs text-gray-500 uppercase font-black italic tracking-wider">
                                            ( {base.toFixed(2)} EUR. наем + {RENTAL_DEPOSIT.toFixed(2)} EUR. депозит )
                                        </p>
                                    )}
                                </div>
                            );
                        })}

                        {shippingMethod === 'econt' && (
                            <div className="flex justify-between text-sm italic text-blue-500 uppercase font-black border-t border-white/5 pt-4">
                                <span>ДОСТАВКА (ЕКОНТ)</span>
                                <span>4.50 EUR.</span>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-between text-3xl md:text-4xl font-black text-blue-600 mb-8 italic uppercase tracking-tighter border-t-2 border-blue-600 pt-6">
                        <span>Общо</span>
                        <span>{total.toFixed(2)} EUR.</span>
                    </div>

                    {selectedCardId !== 'new' && (
                        <button
                            type="button"
                            onClick={handleFinalOrder}
                            className="w-full bg-blue-600 hover:bg-white hover:text-black py-5 md:py-6 font-black uppercase tracking-widest text-xs md:text-sm transition-all active:scale-95 shadow-lg shadow-blue-600/20"
                        >
                            ПОТВЪРДИ ПЛАЩАНЕТО
                        </button>
                    )}
                </div>
            </div>

            {/* МОДАЛ ЕКОНТ */}
            {showMap && (
                <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-2 md:p-6">
                    <div className="bg-[#0a0a0a] border border-blue-600/30 w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
                        <div className="p-4 md:p-6 border-b border-white/5 flex justify-between items-center bg-[#111]">
                            <h2 className="text-xl md:text-2xl font-black uppercase italic border-l-4 border-blue-600 pl-4 leading-none">Избор на Еконт офис</h2>
                            <button
                                type="button"
                                onClick={() => setShowMap(false)}
                                className="text-gray-500 hover:text-white transition text-2xl md:text-3xl leading-none"
                            >
                                ✕
                            </button>
                        </div>
                        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                            <div className="w-full md:w-1/3 border-r border-white/5 p-4 md:p-6 overflow-y-auto">
                                <input
                                    type="text"
                                    placeholder="Търси град..."
                                    className="w-full bg-white/5 border border-white/10 px-4 py-3 text-base md:text-xs uppercase font-bold outline-none focus:border-blue-600 transition mb-6"
                                    onChange={(e) => setSearchCity(e.target.value)}
                                />
                                <div className="space-y-6">
                                    {filteredCities.map(city => (
                                        <div key={city}>
                                            <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest mb-3 border-b border-blue-600/20 pb-1">{city}</p>
                                            <div className="space-y-2">
                                                {econtData[city].map(office => (
                                                    <div
                                                        key={office.id}
                                                        onClick={() => {
                                                            setSelectedOffice({ name: office.name, address: office.address });
                                                            setShowMap(false);
                                                        }}
                                                        className="p-3 bg-white/5 border border-white/5 hover:border-blue-600 cursor-pointer transition group"
                                                    >
                                                        <p className="text-[10px] font-black uppercase group-hover:text-blue-500 leading-tight">{office.name}</p>
                                                        <p className="text-[8px] text-gray-500 uppercase tracking-tighter mt-1">{office.address}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="hidden md:block flex-1 bg-[#050505] relative">
                                <iframe
                                    src="https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d11639.2312345678!2d27.9100!3d43.2100!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1sbg!2sbg!4v1234567890"
                                    className="w-full h-full grayscale invert opacity-40 contrast-125"
                                    style={{ border: 0 }}
                                    allowFullScreen
                                    loading="lazy"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ЕКРАН ПРИ УСПЕШНА ПОРЪЧКА */}
            {isSuccess && (
                <div className="fixed inset-0 z-[2000] bg-[#0a0a0a] flex flex-col items-center justify-center p-6 animate-in fade-in duration-500">
                    <div className="w-24 h-24 rounded-full bg-blue-600/10 flex items-center justify-center mb-8 border border-blue-600 shadow-[0_0_40px_rgba(37,99,235,0.4)]">
                        <svg className="w-12 h-12 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                    <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tighter italic text-blue-600 mb-4 text-center">
                        Успешна поръчка!
                    </h2>
                    <p className="text-gray-400 text-xs md:text-sm font-bold uppercase tracking-widest text-center max-w-md">
                        Благодарим ти! Твоята поръчка е приета успешно. <br /><br />
                        <span className="text-blue-500 animate-pulse">Пренасочване към профила...</span>
                    </p>
                </div>
            )}
        </div>
    );
}
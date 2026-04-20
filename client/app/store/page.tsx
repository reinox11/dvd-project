'use client';
import { useState } from 'react';

export default function StorePage() {
    // 1. Стейтове за формата (Сменихме question на message, за да работи със сървъра)
    const [formData, setFormData] = useState({ name: '', email: '', message: '' });
    const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');

    // 2. РЕАЛНА функция за изпращане на имейл към ${process.env.NEXT_PUBLIC_API_URL}/contact
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('sending');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/contact`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData), // Изпращаме име, мейл и съобщение
            });

            if (response.ok) {
                setStatus('success');
                setFormData({ name: '', email: '', message: '' }); // Изчистваме формата
                setTimeout(() => setStatus('idle'), 3000);
            } else {
                setStatus('error');
                setTimeout(() => setStatus('idle'), 3000);
            }
        } catch (err) {
            console.error("Грешка при изпращане:", err);
            setStatus('error');
            setTimeout(() => setStatus('idle'), 3000);
        }
    };

    return (
        /* ГЛАВЕН КОНТЕЙНЕР: Адаптиран за мобилни с px-4/px-6 */
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 md:pt-32 pb-20 px-4 md:px-6 font-sans">
            <div className="max-w-6xl mx-auto">

                {/* ЗАГЛАВИЕ СЪС СИНЯ ЛИНИЯ: text-3xl на мобилни, text-5xl на десктоп */}
                <div className="border-l-4 border-blue-600 pl-4 md:pl-6 mb-12 md:mb-16">
                    <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tighter italic leading-none">Нашият Магазин</h1>
                    <p className="text-gray-500 text-[10px] md:text-xs mt-4 uppercase tracking-[0.3em]">Централен офис ● Варна</p>
                </div>

                {/* ГРИД СИСТЕМА: 1 колона на мобилни, 2 на голям екран */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 md:gap-16 items-start">

                    {/* 🔥 ЛЯВА ЧАСТ: ВИЗУАЛИЗАЦИЯ НА МАГАЗИНА */}
                    <div className="space-y-8 md:space-y-10">
                        {/* Контейнер за снимката с ховър ефекти */}
                        <div className="aspect-video bg-[#111] border border-white/10 relative overflow-hidden group shadow-2xl">
                            <div className="absolute inset-0 bg-blue-600/5 group-hover:bg-transparent transition-all duration-500 z-10" />

                            <img
                                src="/cinemedia-shop-exterior.png"
                                alt="CineMedia Shop Exterior"
                                className="w-full h-full object-cover grayscale-[20%] group-hover:grayscale-0 transition-all duration-1000 group-hover:scale-105"
                                onError={(e) => { 
                                    // Резервен вариант, ако твоето изображение не се зареди
                                    e.currentTarget.src = "https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&q=80&w=1000"; 
                                }}
                            />

                            <div className="absolute bottom-4 left-4 md:bottom-6 md:left-6 bg-blue-600 px-3 md:px-4 py-1.5 md:py-2 font-black uppercase text-[8px] md:text-[10px] italic shadow-2xl z-20">
                                CINEMEDIA-SHOP HQ ● VARNA
                            </div>
                        </div>

                        {/* Информационни карета (Контакти и Време) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                            <div className="bg-[#111] p-6 md:p-8 border border-white/5 hover:border-blue-600/30 transition-all shadow-xl">
                                <h3 className="text-blue-500 font-black text-[9px] md:text-[10px] uppercase tracking-widest mb-4 italic">● Контакти</h3>
                                <p className="text-base md:text-lg font-bold uppercase tracking-tighter">+359 888 123 456</p>
                                <p className="text-[10px] md:text-xs text-gray-500 mt-2 font-medium tracking-wide">teodorstoyanov26@itpg-varna.bg</p>
                            </div>
                            <div className="bg-[#111] p-6 md:p-8 border border-white/5 hover:border-blue-600/30 transition-all shadow-xl">
                                <h3 className="text-blue-500 font-black text-[9px] md:text-[10px] uppercase tracking-widest mb-4 italic">● Работно Време</h3>
                                <p className="text-xs md:text-sm font-bold uppercase leading-tight">Пон - Пет: 10:00 - 20:00</p>
                                <p className="text-[10px] md:text-sm font-bold uppercase text-gray-400 mt-2">Събота: 11:00 - 18:00</p>
                            </div>
                        </div>
                    </div>

                    {/* ДЯСНА ЧАСТ: КАРТА С ЧЕКПОИНТ И ФОРМА */}
                    <div className="space-y-8 md:space-y-10">
                        {/* 📍 КАРТА С ФИЗИЧЕСКИ МАРКЕР (ЧЕКПОИНТ) */}
                        <div className="h-[250px] md:h-[300px] w-full border border-white/10 grayscale invert opacity-70 hover:opacity-100 transition-all duration-700 overflow-hidden shadow-2xl relative">
                            <iframe
                                src="https://maps.google.com/maps?q=ul.%20Preslav%201,%20Varna&t=&z=17&ie=UTF8&iwloc=&output=embed"
                                width="100%"
                                height="100%"
                                style={{ border: 0 }}
                                allowFullScreen
                                loading="lazy"
                                title="DVD-SHOP Location"
                            />
                            {/* Етикет върху картата за по-як 3D/Tech дизайн */}
                            <div className="absolute top-4 left-4 bg-black/80 backdrop-blur-md border border-blue-600/50 px-3 py-1 rounded-full pointer-events-none">
                                <p className="text-[8px] font-black text-blue-500 uppercase tracking-widest">
                                    📍 CHECKPOINT: CINEMEDIA-SHOP HQ
                                </p>
                            </div>
                        </div>

                        {/* Форма за запитвания */}
                        <div className="bg-[#111] p-6 md:p-10 border border-white/5 shadow-2xl relative overflow-hidden">
                            <h3 className="text-[10px] md:text-xs font-black uppercase tracking-[0.3em] text-blue-500 mb-6 md:mb-8 italic">● Задай ни въпрос</h3>

                            <form className="space-y-4" onSubmit={handleSubmit}>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <input
                                        required
                                        type="text"
                                        placeholder="ИМЕ"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="bg-black/40 border border-white/10 p-4 text-[10px] focus:border-blue-600 outline-none font-bold uppercase transition-all"
                                    />
                                    <input
                                        required
                                        type="email"
                                        placeholder="EMAIL"
                                        value={formData.email}
                                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                        className="bg-black/40 border border-white/10 p-4 text-[10px] focus:border-blue-600 outline-none font-bold uppercase transition-all"
                                    />
                                </div>
                                <textarea
                                    required
                                    placeholder="ТВОЯТ ВЪПРОС..."
                                    rows={4}
                                    value={formData.message}
                                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                    className="w-full bg-black/40 border border-white/10 p-4 text-[10px] focus:border-blue-600 outline-none font-bold uppercase resize-none transition-all"
                                />
                                <button
                                    disabled={status === 'sending'}
                                    className={`w-full py-4 font-black uppercase text-[10px] tracking-widest transition-all italic active:scale-95 shadow-xl ${status === 'success' ? 'bg-green-600 text-white' :
                                            status === 'error' ? 'bg-red-600 text-white' :
                                                'bg-white text-black hover:bg-blue-600 hover:text-white'
                                        }`}
                                >
                                    {status === 'idle' && 'ИЗПРАТИ ЗАПИТВАНЕ'}
                                    {status === 'sending' && 'ИЗПРАЩАНЕ...'}
                                    {status === 'success' && 'УСПЕШНО ИЗПРАТЕНО!'}
                                    {status === 'error' && 'ГРЕШКА ПРИ ИЗПРАЩАНЕ'}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
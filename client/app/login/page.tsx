'use client'; // Next.js клиентски компонент

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast, { Toaster } from 'react-hot-toast'; // Вмъкваме библиотеката за известия

export default function LoginPage() {
    // 1. СТЕЙТОВЕ (Държатели на информация)
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false); // За окото на паролата
    const [isLoading, setIsLoading] = useState(false); // За деактивиране на бутона при работа

    const router = useRouter();

    // 🚀 ЛОГИКА ЗА ВХОД
    const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const loginToast = toast.loading('Проверка на данните...');

    try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
        });

        const data = await res.json();

        if (res.ok) {
            toast.success(`Добре дошъл отново!`, { id: loginToast });

            // ✅ ЗАПИСВАМЕ И ДВЕТЕ НЕЩА:
            localStorage.setItem('user', JSON.stringify(data.user));
            localStorage.setItem('token', data.token); // <--- ВАЖНОТО!

            window.dispatchEvent(new Event('storage'));

            // Пренасочваме директно към профила, за да тестваме
            setTimeout(() => router.push("/"), 1500); 
        } else {
            toast.error(data.error || "Грешка при вход", { id: loginToast });
        }
    } catch (err) {
        toast.error("Сървърът не отговаря!", { id: loginToast });
    } finally {
        setIsLoading(false);
    }
};

    return (
        <div className="relative min-h-screen flex items-center justify-center p-4 md:p-6 font-sans text-white bg-[#0a0a0a]">

            {/* Трябва да имаме Toaster тук, за да виждаме съобщенията */}
            <Toaster position="top-center" reverseOrder={false} />

            {/* 🎬 ФОНОВА СНИМКА */}
            <div className="absolute inset-0 z-0">
                <img
                    src="/hero-cinema.jpg"
                    alt="Background"
                    className="w-full h-full object-cover opacity-30"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-[#0a0a0a]"></div>
            </div>

            {/* 💳 КАРТА НА ФОРМАТА */}
            <div className="relative z-10 bg-[#111]/90 backdrop-blur-md p-6 sm:p-8 rounded-2xl shadow-2xl w-full max-w-md border border-white/10 transition-all hover:border-white/20">

                <h2 className="text-3xl sm:text-4xl font-black mb-8 sm:mb-10 text-center tracking-tighter uppercase italic leading-none">
                    Влез
                </h2>

                <form onSubmit={handleLogin} className="flex flex-col gap-5 sm:gap-6">
                    {/* ПОЛЕ: ИМЕЙЛ */}
                    <div className="flex flex-col gap-2">
                        <label className="text-[9px] sm:text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Имейл адрес</label>
                        <input
                            type="email"
                            placeholder="name@example.com"
                            className="bg-[#1a1a1a] border border-[#333] p-4 rounded-xl text-white outline-none focus:border-blue-500 transition placeholder-gray-600 text-sm"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    {/* ПОЛЕ: ПАРОЛА */}
                    <div className="flex flex-col gap-2 relative">
                        <label className="text-[9px] sm:text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Парола</label>
                        <div className="relative">
                            <input
                                type={showPassword ? "text" : "password"}
                                placeholder="••••••••"
                                className="w-full bg-[#1a1a1a] border border-[#333] p-4 rounded-xl text-white outline-none focus:border-blue-500 transition pr-12 placeholder-gray-600 text-sm"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required
                            />
                            {/* БУТОН "ОКО" */}
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors p-1"
                            >
                                {showPassword ? (
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                                    </svg>
                                ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* БУТОН ЗА ВХОД */}
                    <button
                        type="submit"
                        disabled={isLoading}
                        className={`bg-blue-600 text-white py-4 rounded-xl font-black uppercase tracking-widest active:scale-[0.98] transition-all shadow-xl mt-2 text-xs sm:text-sm ${isLoading ? 'opacity-50 cursor-not-allowed' : 'hover:bg-blue-500'}`}
                    >
                        {isLoading ? 'Проверка...' : 'Влез в профила'}
                    </button>
                </form>

                {/* ЛИНК КЪМ РЕГИСТРАЦИЯ */}
                <p className="mt-10 text-center text-gray-500 text-[10px] font-bold uppercase tracking-widest leading-relaxed">
                    Нямаш акаунт? <Link href="/register" className="text-blue-500 hover:text-blue-400 transition underline underline-offset-8 decoration-2 block sm:inline mt-2 sm:mt-0">Регистрирай се тук</Link>
                </p>
            </div>
        </div>
    );
}
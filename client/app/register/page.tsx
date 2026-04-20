'use client'; // Указваме на Next.js, че това е клиентски компонент (има интеракция)

import { useState } from 'react';
import { useRouter } from 'next/navigation'; // За пренасочване към друга страница
import Link from 'next/link';
import toast, { Toaster } from 'react-hot-toast'; // Библиотеката за красиви известия

export default function Register() {
    // 1. СТЕЙТОВЕ (Памeтта на компонента)

    // Съхранява какво пише потребителят в полетата
    const [formData, setFormData] = useState({ name: '', email: '', password: '' });

    // Контролира дали паролата се вижда или е на точки (••••)
    const [showPassword, setShowPassword] = useState(false);

    // Следи дали в момента чакаме отговор от сървъра (за да блокираме бутона)
    const [isLoading, setIsLoading] = useState(false);

    const router = useRouter(); // Инициализираме навигацията

    // 2. ЛОГИКА ЗА ИЗПРАЩАНЕ (Brain на формата)
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault(); // Спира презареждането на страницата при натискане на бутона
        setIsLoading(true); // Пускаме "режим на зареждане"

        // Показваме "балонче", което казва на потребителя "Почакай малко..."
        const loadingToast = toast.loading('Обработка на регистрацията...');

        try {
            // Правим заявка към нашия бекенд на порт 5000
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            const data = await response.json();

            if (response.ok) {
                // Ако всичко е наред, сменяме "балончето" на зелено (Success)
                toast.success('Успешна регистрация! Добре дошли.', { id: loadingToast });

                // Изчакваме 2 секунди и пращаме потребителя към логина
                setTimeout(() => router.push('/login'), 2000);
            } else {
                // Ако сървърът върне грешка (напр. зает имейл), показваме червено "балонче"
                toast.error(data.error || 'Грешка при регистрация', { id: loadingToast });
            }
        } catch (error) {
            // Ако сървърът изобщо не е пуснат
            toast.error('Сървърът не отговаря (Провери порт 5000)', { id: loadingToast });
        } finally {
            setIsLoading(false); // Спираме режима на зареждане, независимо от резултата
        }
    };

    return (
        // ГЛАВЕН КОНТЕЙНЕР: Центрира всичко и слага тъмен фон
        <div className="relative min-h-screen flex items-center justify-center p-4 md:p-6 text-white font-sans bg-[#0a0a0a]">

            {/* ТОВА Е ВАЖНО: Компонентът-контейнер, в който се "раждат" известията */}
            <Toaster position="top-center" reverseOrder={false} />

            {/* ФОНОВА СНИМКА: Кинематографичен ефект с лека прозрачност */}
            <div className="absolute inset-0 z-0">
                <img
                    src="/hero-cinema.jpg"
                    alt="Background"
                    className="w-full h-full object-cover opacity-30"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-[#0a0a0a]"></div>
            </div>

            {/* КАРТАТА НА ФОРМАТА (Стъклен ефект с backdrop-blur) */}
            <div className="relative z-10 max-w-md w-full bg-[#111]/90 backdrop-blur-md rounded-2xl shadow-2xl p-6 sm:p-8 border border-white/10 transition-all hover:border-white/20">

                <h2 className="text-3xl sm:text-4xl font-black text-center text-white mb-8 tracking-tighter uppercase italic leading-none">
                    Създай профил
                </h2>

                <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
                    {/* ПОЛЕ ЗА ИМЕ */}
                    <div>
                        <label className="block text-[9px] sm:text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 ml-1">Име</label>
                        <input
                            type="text"
                            required
                            placeholder="Ivan"
                            className="w-full px-4 py-3 bg-[#1a1a1a] border border-[#333] rounded-xl focus:border-blue-500 outline-none text-white transition placeholder-gray-600 text-sm"
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        />
                    </div>

                    {/* ПОЛЕ ЗА ИМЕЙЛ */}
                    <div>
                        <label className="block text-[9px] sm:text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 ml-1">Имейл адрес</label>
                        <input
                            type="email"
                            required
                            placeholder="ivan@gmail.com"
                            className="w-full px-4 py-3 bg-[#1a1a1a] border border-[#333] rounded-xl focus:border-blue-500 outline-none text-white transition placeholder-gray-600 text-sm"
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        />
                    </div>

                    {/* ПОЛЕ ЗА ПАРОЛА */}
                    <div className="relative">
                        <label className="block text-[9px] sm:text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 ml-1">Парола</label>
                        <input
                            type={showPassword ? "text" : "password"}
                            required
                            placeholder="••••••••"
                            className="w-full px-4 py-3 bg-[#1a1a1a] border border-[#333] rounded-xl focus:border-blue-500 outline-none text-white transition pr-12 placeholder-gray-600 text-sm"
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        />

                        {/* ИКОНАТА "ОКО" (Превключвател) */}
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-4 top-[32px] sm:top-[34px] text-gray-500 hover:text-white transition p-1"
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

                    {/* БУТОНЪТ: Променя се визуално, ако чакаме отговор (isLoading) */}
                    <button
                        type="submit"
                        disabled={isLoading}
                        className={`w-full ${isLoading ? 'bg-gray-700 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500'} text-white py-4 rounded-xl font-black uppercase tracking-widest active:scale-95 transition shadow-xl mt-2 text-xs sm:text-sm`}
                    >
                        {isLoading ? 'Обработка...' : 'Регистрирай се'}
                    </button>
                </form>

                {/* ЛИНК КЪМ ЛОГИН СТРАНИЦАТА */}
                <p className="mt-8 text-center text-[10px] font-bold uppercase tracking-widest text-gray-500 leading-relaxed">
                    Вече имаш профил? <Link href="/login" className="text-blue-500 hover:text-blue-400 transition underline underline-offset-8 decoration-2 block sm:inline mt-2 sm:mt-0">Влез тук</Link>
                </p>
            </div>
        </div>
    );
}
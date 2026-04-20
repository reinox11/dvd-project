'use client';
import React, { useState } from 'react';
import Cards from 'react-credit-cards-2';
import 'react-credit-cards-2/dist/es/styles-compiled.css';

type FocusedField = "name" | "number" | "expiry" | "cvc" | "";

interface CardData {
    number: string;
    expiry: string;
    cvc: string;
    name: string;
}

interface CardFormProps {
    onSuccess: (cardData: CardData) => void;
    onCancel: () => void;
    // 🔥 НОВО: Добавяме submitText, за да променяме етикета на бутона
    submitText?: string;
}

// 🔥 Деструктурираме submitText тук
export default function InteractiveCard({ onSuccess, onCancel, submitText }: CardFormProps) {
    const [loading, setLoading] = useState(false);
    const [state, setState] = useState<CardData>({
        number: '',
        expiry: '',
        cvc: '',
        name: '',
    });
    const [focus, setFocus] = useState<FocusedField>("");

    const handleInputChange = (evt: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = evt.target;
        let formattedValue = value;

        if (name === 'number') formattedValue = value.replace(/\D/g, '').substring(0, 16);
        if (name === 'expiry') formattedValue = value.replace(/\D/g, '').substring(0, 4);
        if (name === 'cvc') formattedValue = value.replace(/\D/g, '').substring(0, 3);

        if (name === 'name') {
            formattedValue = value.replace(/[^a-zA-Z\s]/g, '').substring(0, 25);
        }

        setState((prev) => ({ ...prev, [name]: formattedValue }));
    };

    const handleInputFocus = (evt: React.FocusEvent<HTMLInputElement>) => {
        setFocus(evt.target.name as FocusedField);
    };

    const handleAction = async (e: React.MouseEvent) => {
        e.preventDefault();

        const isFormValid = state.number.length === 16 && state.name.length >= 3 && state.expiry.length === 4 && state.cvc.length === 3;
        if (!isFormValid) {
            alert("Моля, попълнете коректно всички полета на картата.");
            return;
        }

        const storedUser = localStorage.getItem('user');
        if (!storedUser) return;
        const user = JSON.parse(storedUser);

        setLoading(true);
        try {
            const brand = state.number.startsWith('4') ? 'Visa' : 'Mastercard';
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments/add`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_email: user.email,
                    card_brand: brand,
                    card_holder: state.name,
                    last_four: state.number.slice(-4),
                    expiry_date: state.expiry
                })
            });

            if (res.ok) {
                onSuccess(state);
            } else {
                alert("Грешка при запазване на картата.");
            }
        } catch (err) {
            console.error("Грешка:", err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-[#111] p-10 border border-white/10 shadow-2xl animate-in zoom-in-95 duration-300 w-full max-w-xl mx-auto mt-6">
            <div className="mb-12">
                <Cards
                    number={state.number}
                    expiry={state.expiry}
                    cvc={state.cvc}
                    name={state.name}
                    focused={focus}
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <input
                    type="text"
                    name="number"
                    placeholder="НОМЕР НА КАРТАТА"
                    className="col-span-2 bg-black/60 border border-white/10 p-4 text-[11px] focus:border-blue-600 outline-none font-mono text-white tracking-widest"
                    onChange={handleInputChange}
                    onFocus={handleInputFocus}
                    value={state.number}
                />
                <input
                    type="text"
                    name="name"
                    placeholder="ИМЕ НА КАРТОДЪРЖАТЕЛ"
                    className="col-span-2 bg-black/60 border border-white/10 p-4 text-[11px] focus:border-blue-600 outline-none uppercase font-black text-white"
                    onChange={handleInputChange}
                    onFocus={handleInputFocus}
                    value={state.name}
                />
                <input
                    type="text"
                    name="expiry"
                    placeholder="ММ/ГГ"
                    className="bg-black/60 border border-white/10 p-4 text-[11px] focus:border-blue-600 outline-none text-white font-mono"
                    onChange={handleInputChange}
                    onFocus={handleInputFocus}
                    value={state.expiry}
                />
                <input
                    type="text"
                    name="cvc"
                    placeholder="CVC"
                    className="bg-black/60 border border-white/10 p-4 text-[11px] focus:border-blue-600 outline-none text-white font-mono"
                    onChange={handleInputChange}
                    onFocus={handleInputFocus}
                    value={state.cvc}
                />

                <div className="col-span-2 flex gap-3 pt-6">
                    <button
                        disabled={loading}
                        type="button"
                        onClick={handleAction}
                        className="flex-1 bg-blue-600 hover:bg-white hover:text-black py-5 text-[10px] font-black uppercase tracking-[0.2em] transition-all active:scale-95 text-white disabled:opacity-50"
                    >
                        {/* 🔥 Динамичен текст според подаденото свойство */}
                        {loading ? 'ОБРАБОТКА...' : (submitText || 'ЗАПАЗИ КАРТА')}
                    </button>
                    <button type="button" onClick={onCancel} className="px-8 bg-red-600/10 text-red-500 hover:bg-red-600 hover:text-white py-5 text-[10px] font-black uppercase tracking-widest transition-all">
                        ОТКАЗ
                    </button>
                </div>
            </div>
        </div>
    );
}
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "../components/Navbar"; // 👈 ВАЖНО: Импортираме менюто

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    title: "DVD-SHOP",
    description: "Най-добрият магазин за филми",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="bg">
            <body
                className={`${geistSans.variable} ${geistMono.variable} antialiased bg-gray-50`}
                suppressHydrationWarning={true}
            >
                {/* 👇 ТУК СЛАГАМЕ МЕНЮТО, ЗА ДА СЕ ВИЖДА НАВСЯКЪДЕ */}
                <Navbar />

                {children}
            </body>
        </html>
    );
}
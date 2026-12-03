import type { Metadata } from 'next';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/courier-prime/400-italic.css';
import '@fontsource/courier-prime/700-italic.css';
import '@fontsource/noto-sans-telugu/400.css';
import '@fontsource/noto-sans-telugu/700.css';
import './globals.css';
import { StorageProvider } from '@/components/storage-provider';
export const metadata: Metadata = { title: 'Pitch Raatalu — Your story starts here', description: 'A quiet workspace for writing screenplays in English and Telugu.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body><StorageProvider backend={process.env.STORAGE_BACKEND === 'supabase' ? 'supabase' : 'local'}>{children}</StorageProvider></body></html>; }

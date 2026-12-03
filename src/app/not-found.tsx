import Link from 'next/link';
export default function NotFound() { return <main className="error-page"><h1>Screenplay not found</h1><p>It may have been deleted or moved.</p><Link className="button primary" href="/">Back to screenplays</Link></main>; }

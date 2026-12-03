'use client';
export default function ErrorPage({ reset }: {reset:()=>void}) { return <main className="error-page"><h1>We couldn’t open the workspace</h1><p>Your saved screenplays remain in the local database.</p><button className="button primary" onClick={reset}>Try again</button></main>; }

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Hackathon Starter</h1>
      <p className="mt-2 text-sm text-zinc-500">
        Next.js · TypeScript · Tailwind CSS · Prisma
      </p>
      <p className="mt-8 text-sm">
        <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono dark:bg-zinc-800">
          src/app/page.tsx
        </code>
        를 수정해서 시작하세요.
      </p>
    </main>
  );
}

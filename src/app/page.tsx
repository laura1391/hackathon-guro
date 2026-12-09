import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { createPost } from "./actions";

async function PostList() {
  // DB 조회는 요청 시점 데이터이므로 connection() 후 Suspense로 스트리밍
  await connection();
  const posts = await prisma.post.findMany({ orderBy: { createdAt: "desc" } });

  if (posts.length === 0) {
    return <p className="text-sm text-zinc-500">아직 게시물이 없습니다.</p>;
  }

  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {posts.map((post) => (
        <li key={post.id} className="flex items-center justify-between py-3">
          <span>{post.title}</span>
          <time className="text-xs text-zinc-500">
            {post.createdAt.toLocaleString("ko-KR")}
          </time>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Hackathon Starter</h1>
      <p className="mt-2 text-sm text-zinc-500">
        Next.js · TypeScript · Tailwind CSS · Prisma (SQLite)
      </p>

      <form action={createPost} className="mt-8 flex gap-2">
        <input
          name="title"
          placeholder="새 게시물 제목"
          required
          className="flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:focus:border-zinc-100"
        />
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
        >
          추가
        </button>
      </form>

      <section className="mt-8">
        <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중…</p>}>
          <PostList />
        </Suspense>
      </section>
    </main>
  );
}

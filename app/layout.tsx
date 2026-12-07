import type { ReactNode } from "react"
import "./globals.css"

export const metadata = {
  title: "Лаборатория сетей",
  description: "Конспекты, экзаменационные вопросы и интерактивный симулятор компьютерных сетей.",
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>
}

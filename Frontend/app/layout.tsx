import "@fontsource/mukta/400.css"
import "@fontsource/mukta/600.css"
import "@fontsource/mukta/700.css"
import "@fontsource/mukta/800.css"
import "./globals.css"
import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import { App } from "@/components/book.tsx"

export const metadata: Metadata = {
  title: "FinAI: know what you can spend today",
  description: "Money planning for people whose pay changes every week. In English and Hindi.",
}
export const viewport: Viewport = { themeColor: "#ffffff" }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <App>{children}</App>
      </body>
    </html>
  )
}

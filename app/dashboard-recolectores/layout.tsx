import MarcoApp from "@/app/components/marco-app";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <MarcoApp rol="collector">{children}</MarcoApp>;
}

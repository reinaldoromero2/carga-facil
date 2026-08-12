import { Link, useLocation } from "wouter";
import { PackageOpen, Truck, Calculator, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { DataManager } from "@/components/DataManager";

const navItems = [
  { name: "Calculadora", path: "/", icon: Calculator },
  { name: "Caminhões", path: "/caminhoes", icon: Truck },
  { name: "Fardos", path: "/fardos", icon: PackageOpen },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside className="w-64 border-r bg-sidebar flex-col hidden md:flex print:hidden">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <Truck className="h-6 w-6 text-sidebar-primary mr-3" />
          <span className="font-display font-bold text-lg text-sidebar-foreground tracking-tight">
            Carga Fácil
          </span>
        </div>
        
        <div className="flex-1 py-6 flex flex-col gap-1 px-3">
          {navItems.map((item) => {
            const isActive = location === item.path;
            const Icon = item.icon;
            
            return (
              <Link 
                key={item.path} 
                href={item.path}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                  isActive 
                    ? "bg-sidebar-accent text-sidebar-accent-foreground" 
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.name}
              </Link>
            );
          })}
        </div>
        
        <div className="p-4 border-t border-sidebar-border space-y-1">
          <DataManager />
          <div className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-sidebar-foreground/70 hover:text-sidebar-foreground cursor-pointer">
            <LogOut className="h-4 w-4" />
            Sair
          </div>
          <p className="px-3 py-1 text-xs text-sidebar-foreground/40 select-none pointer-events-none">
            By: Reinaldo Romero
          </p>
        </div>
      </aside>
      
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <header className="h-16 border-b bg-card flex items-center px-4 md:hidden shrink-0">
          <Truck className="h-6 w-6 text-primary mr-3" />
          <span className="font-display font-bold text-lg">Carga Fácil</span>
        </header>
        
        <div className="flex-1 overflow-auto p-4 md:p-8">
          {children}
        </div>
      </main>
      
      {/* Mobile Nav */}
      <nav className="fixed bottom-0 left-0 right-0 border-t bg-card md:hidden flex pb-safe">
        {navItems.map((item) => {
          const isActive = location === item.path;
          const Icon = item.icon;
          
          return (
            <Link 
              key={item.path} 
              href={item.path}
              className={cn(
                "flex-1 flex flex-col items-center justify-center gap-1 py-3 text-xs font-medium transition-colors",
                isActive 
                  ? "text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-5 w-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

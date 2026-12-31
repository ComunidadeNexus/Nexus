import { useNavigate } from "react-router-dom";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";

const CaktoComingSoon = () => {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center p-4">
      <div className="glass-card relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-2xl p-8 text-center sm:p-12">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
          <Wallet className="h-10 w-10 text-primary" />
        </div>
        <h1 className="gradient-text mb-4 text-3xl font-bold">Pagamentos</h1>
        <p className="mb-8 text-lg text-muted-foreground">
          A Nexus vai ligar um gateway novo mais para frente. Por enquanto a vitrine funciona com
          contato direto entre comprador e vendedor.
        </p>
        <div className="mb-8 flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-medium text-primary/80">
          Em breve
        </div>
        <Button
          onClick={() => navigate("/marketplace")}
          variant="outline"
          className="min-h-11 w-full"
        >
          Ir ao marketplace
        </Button>
      </div>
    </div>
  );
};

export default CaktoComingSoon;

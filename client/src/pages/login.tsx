import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Eye, EyeOff, Moon, Sun, TrendingUp, Shield, Zap, KeyRound } from "lucide-react";
import { SiBitcoin, SiEthereum } from "react-icons/si";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast({
        title: "Error",
        description: "Please enter email and password",
        variant: "destructive",
      });
      return;
    }

    if (showAccessCode && !accessCode) {
      toast({
        title: "Error",
        description: "Please enter your access code",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    const result = await login(email, password, showAccessCode ? accessCode : undefined);
    setIsLoading(false);

    if (result.success) {
      toast({
        title: "Welcome back",
        description: "Successfully logged in to Pro Kraken Trading",
      });
      setLocation("/dashboard");
    } else if (result.requiresAccessCode) {
      setShowAccessCode(true);
      toast({
        title: "Access Code Required",
        description: "Please enter the 6-digit access code provided by your administrator",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Login Failed",
        description: result.error || "Invalid credentials",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <div className="hidden lg:flex lg:flex-1 bg-sidebar relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-transparent to-transparent" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-sidebar-foreground">
          <div>
            <div className="flex items-center gap-3 mb-16">
              <div className="w-12 h-12 rounded-lg bg-primary flex items-center justify-center">
                <SiBitcoin className="w-7 h-7 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Pro Kraken</h1>
                <p className="text-sm text-sidebar-foreground/70">Trading Platform</p>
              </div>
            </div>
            
            <div className="space-y-8 max-w-md">
              <h2 className="text-4xl font-bold leading-tight">
                Trade Crypto with Confidence
              </h2>
              <p className="text-lg text-sidebar-foreground/80">
                Access real-time market data, secure P2P trading, and professional portfolio management tools.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 mt-12">
            <div className="bg-sidebar-accent/50 rounded-lg p-4">
              <TrendingUp className="w-8 h-8 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Real-Time Data</h3>
              <p className="text-sm text-sidebar-foreground/70">Live market prices</p>
            </div>
            <div className="bg-sidebar-accent/50 rounded-lg p-4">
              <Shield className="w-8 h-8 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Secure</h3>
              <p className="text-sm text-sidebar-foreground/70">Bank-level security</p>
            </div>
            <div className="bg-sidebar-accent/50 rounded-lg p-4">
              <Zap className="w-8 h-8 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Fast</h3>
              <p className="text-sm text-sidebar-foreground/70">Instant transfers</p>
            </div>
          </div>

          <div className="flex items-center gap-6 mt-12 opacity-50">
            <SiBitcoin className="w-8 h-8" />
            <SiEthereum className="w-8 h-8" />
            <span className="text-xl font-bold">USDT</span>
            <span className="text-xl font-bold">XRP</span>
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="flex justify-between items-center mb-8">
            <div className="lg:hidden flex items-center gap-2">
              <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
                <SiBitcoin className="w-5 h-5 text-primary-foreground" />
              </div>
              <span className="text-xl font-bold">Pro Kraken</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              data-testid="button-theme-toggle"
            >
              {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </Button>
          </div>

          <Card className="border-card-border">
            <CardHeader className="space-y-1 pb-4">
              <h2 className="text-2xl font-bold tracking-tight">Welcome back</h2>
              <p className="text-muted-foreground">
                {showAccessCode ? "Enter your access code to complete sign in" : "Sign in to your trading account"}
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading || showAccessCode}
                    data-testid="input-email"
                    className="h-11"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isLoading || showAccessCode}
                      data-testid="input-password"
                      className="h-11 pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-11 w-11"
                      onClick={() => setShowPassword(!showPassword)}
                      data-testid="button-toggle-password"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <Eye className="w-4 h-4 text-muted-foreground" />
                      )}
                    </Button>
                  </div>
                </div>
                
                {showAccessCode && (
                  <div className="space-y-2">
                    <Label htmlFor="accessCode" className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4" />
                      Access Code
                    </Label>
                    <Input
                      id="accessCode"
                      type="text"
                      placeholder="Enter 6-digit access code"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      disabled={isLoading}
                      data-testid="input-access-code"
                      className="h-11 text-center text-2xl tracking-widest font-mono"
                      maxLength={6}
                    />
                    <p className="text-xs text-muted-foreground">
                      Contact your administrator if you need a new access code
                    </p>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-11 text-base font-semibold"
                  disabled={isLoading}
                  data-testid="button-login"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : showAccessCode ? (
                    "Verify & Sign In"
                  ) : (
                    "Sign In"
                  )}
                </Button>

                {showAccessCode && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setShowAccessCode(false);
                      setAccessCode("");
                    }}
                    data-testid="button-back"
                  >
                    Back to login
                  </Button>
                )}
              </form>

              <div className="mt-6 pt-6 border-t border-border">
                <p className="text-center text-sm text-muted-foreground">
                  Pro Kraken Trading - Secure Cryptocurrency Platform
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

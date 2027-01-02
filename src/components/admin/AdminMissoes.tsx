import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

type Mission = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  metric: string;
  target: number;
  coin_reward: number;
  xp_reward: number;
  is_active: boolean;
  sort_order: number;
};

const emptyForm = {
  slug: "",
  title: "",
  description: "",
  metric: "comments",
  target: 5,
  coin_reward: 10,
  xp_reward: 20,
  is_active: true,
  sort_order: 10,
};

const AdminMissoes = () => {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [userId, setUserId] = useState("");
  const [xpDelta, setXpDelta] = useState("50");

  const load = async () => {
    const { data, error } = await supabase
      .from("weekly_missions")
      .select("*")
      .order("sort_order", { ascending: true });
    if (error) {
      toast.error("Não foi possível carregar as missões.");
      return;
    }
    setMissions((data || []) as Mission[]);
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!form.slug.trim() || !form.title.trim()) {
      toast.error("Slug e título são obrigatórios.");
      return;
    }
    const payload = {
      slug: form.slug.trim(),
      title: form.title.trim(),
      description: form.description.trim() || null,
      metric: form.metric,
      target: Number(form.target),
      coin_reward: Number(form.coin_reward),
      xp_reward: Number(form.xp_reward),
      is_active: form.is_active,
      sort_order: Number(form.sort_order),
    };
    const query = editingId
      ? supabase.from("weekly_missions").update(payload).eq("id", editingId)
      : supabase.from("weekly_missions").insert(payload);
    const { error } = await query;
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editingId ? "Missão atualizada." : "Missão criada.");
    setEditingId(null);
    setForm(emptyForm);
    await load();
  };

  const adjustXp = async () => {
    const { error } = await supabase.rpc("admin_adjust_xp", {
      p_user_id: userId.trim(),
      p_xp: Number(xpDelta),
      p_reason: "Ajuste manual no admin",
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("XP atualizado.");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Missões e XP</h1>
        <p className="text-sm text-muted-foreground">
          Edite a lista semanal e ajuste XP de um membro. As recompensas continuam no servidor.
        </p>
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="font-semibold">Ajustar XP</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            placeholder="ID do usuário"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          />
          <Input
            type="number"
            placeholder="XP (+ ou -)"
            value={xpDelta}
            onChange={(e) => setXpDelta(e.target.value)}
          />
          <Button className="min-h-11" onClick={() => void adjustXp()}>
            Aplicar XP
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="font-semibold">{editingId ? "Editar missão" : "Nova missão"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Slug</Label>
            <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
          <div>
            <Label>Título</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Label>Descrição</Label>
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <Label>Métrica</Label>
            <select
              className="w-full min-h-11 rounded-md border border-input bg-background px-3"
              value={form.metric}
              onChange={(e) => setForm({ ...form, metric: e.target.value })}
            >
              <option value="posts">posts</option>
              <option value="comments">comments</option>
              <option value="votes">votes</option>
              <option value="nucleo_joins">nucleo_joins</option>
            </select>
          </div>
          <div>
            <Label>Meta</Label>
            <Input
              type="number"
              value={form.target}
              onChange={(e) => setForm({ ...form, target: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>Moedas</Label>
            <Input
              type="number"
              value={form.coin_reward}
              onChange={(e) => setForm({ ...form, coin_reward: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>XP</Label>
            <Input
              type="number"
              value={form.xp_reward}
              onChange={(e) => setForm({ ...form, xp_reward: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            checked={form.is_active}
            onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
          />
          <span className="text-sm">Ativa</span>
        </div>
        <Button className="min-h-11" onClick={() => void save()}>
          Salvar missão
        </Button>
      </div>

      <div className="space-y-2">
        {missions.map((mission) => (
          <div
            key={mission.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border p-3"
          >
            <div>
              <p className="font-semibold">{mission.title}</p>
              <p className="text-xs text-muted-foreground">
                {mission.metric} · meta {mission.target} · {mission.coin_reward} moedas ·{" "}
                {mission.xp_reward} XP {mission.is_active ? "" : "· inativa"}
              </p>
            </div>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setEditingId(mission.id);
                setForm({
                  slug: mission.slug,
                  title: mission.title,
                  description: mission.description || "",
                  metric: mission.metric,
                  target: mission.target,
                  coin_reward: mission.coin_reward,
                  xp_reward: mission.xp_reward,
                  is_active: mission.is_active,
                  sort_order: mission.sort_order,
                });
              }}
            >
              Editar
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminMissoes;

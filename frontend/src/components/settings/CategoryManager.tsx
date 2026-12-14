import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ApiClientError,
  accountsApi,
  categoriesApi,
  categoryAdminApi,
  normalizeList,
} from "@/services/api"
import type { Account, TransactionCategory, TransactionType } from "@/types"

interface FormState {
  id: string | null
  name: string
  transaction_type: TransactionType
  default_account_id: string
  description: string
  is_active: boolean
}

const EMPTY: FormState = {
  id: null,
  name: "",
  transaction_type: "penerimaan",
  default_account_id: "",
  description: "",
  is_active: true,
}

const TYPE_LABEL: Record<TransactionType, string> = {
  penerimaan: "Penerimaan",
  pengeluaran: "Pengeluaran",
}

// Penerimaan -> akun pendapatan / aset neto; pengeluaran -> akun beban / aset neto.
function accountsFor(type: TransactionType, accounts: Account[]): Account[] {
  const allowed = type === "penerimaan" ? ["pendapatan", "aset_neto"] : ["beban", "aset_neto"]
  return accounts.filter((a) => allowed.includes(a.account_type) && a.is_active !== false)
}

export function CategoryManager() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY)

  const categories = useQuery({
    queryKey: ["categories", { scope: "admin" }],
    queryFn: () => categoriesApi(),
  })
  const accounts = useQuery({
    queryKey: ["accounts", { scope: "category-form" }],
    queryFn: () => accountsApi.list(),
  })

  const accountList = normalizeList(accounts.data)
  const accountName = (id?: string | null) => {
    const a = accountList.find((x) => String(x.id) === String(id))
    return a ? `${a.code} · ${a.name}` : "-"
  }

  const save = useMutation({
    mutationFn: (f: FormState) => {
      const payload = {
        name: f.name.trim(),
        transaction_type: f.transaction_type,
        default_account_id: Number(f.default_account_id),
        description: f.description.trim() || null,
      }
      return f.id
        ? categoryAdminApi.update(f.id, { ...payload, is_active: f.is_active })
        : categoryAdminApi.create(payload)
    },
    onSuccess: (_d, f) => {
      toast.success(f.id ? "Kategori diperbarui" : "Kategori ditambahkan")
      qc.invalidateQueries({ queryKey: ["categories"] })
      setOpen(false)
    },
    onError: (err) =>
      toast.error(err instanceof ApiClientError ? err.message : "Gagal menyimpan kategori"),
  })

  const openNew = () => {
    setForm(EMPTY)
    setOpen(true)
  }
  const openEdit = (c: TransactionCategory) => {
    setForm({
      id: String(c.id),
      name: c.name,
      transaction_type: c.transaction_type,
      default_account_id: c.default_account_id != null ? String(c.default_account_id) : "",
      description: c.description ?? "",
      is_active: c.is_active === undefined ? true : Boolean(c.is_active),
    })
    setOpen(true)
  }

  const valid = form.name.trim().length > 0 && form.default_account_id !== ""
  const rows = categories.data ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Kategori Transaksi</CardTitle>
          <CardDescription>
            Kategori yang muncul pada form dan pencarian penerimaan/pengeluaran.
          </CardDescription>
        </div>
        <Button size="sm" onClick={openNew}>
          <PlusIcon />
          Tambah Kategori
        </Button>
      </CardHeader>
      <CardContent>
        {categories.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada kategori.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead>Akun Default</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => {
                const active = c.is_active === undefined ? true : Boolean(c.is_active)
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{TYPE_LABEL[c.transaction_type]}</TableCell>
                    <TableCell>{accountName(c.default_account_id)}</TableCell>
                    <TableCell>
                      <Badge variant={active ? "secondary" : "outline"}>
                        {active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Ubah ${c.name}`}
                        onClick={() => openEdit(c)}
                      >
                        <PencilIcon />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Ubah Kategori" : "Tambah Kategori"}</DialogTitle>
            <DialogDescription>
              Akun default dipakai sebagai lawan jurnal saat transaksi diposting.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-name">Nama Kategori</Label>
              <Input
                id="cat-name"
                value={form.name}
                maxLength={200}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Jenis Transaksi</Label>
              <Select
                value={form.transaction_type}
                onValueChange={(v) =>
                  setForm({ ...form, transaction_type: v as TransactionType, default_account_id: "" })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="penerimaan">Penerimaan</SelectItem>
                  <SelectItem value="pengeluaran">Pengeluaran</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Akun Default</Label>
              <Select
                value={form.default_account_id}
                onValueChange={(v) => setForm({ ...form, default_account_id: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih akun" />
                </SelectTrigger>
                <SelectContent>
                  {accountsFor(form.transaction_type, accountList).map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      {a.code} · {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-desc">Deskripsi (opsional)</Label>
              <Input
                id="cat-desc"
                value={form.description}
                maxLength={500}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            {form.id ? (
              <div className="flex items-center justify-between">
                <Label htmlFor="cat-active">Aktif</Label>
                <Switch
                  id="cat-active"
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={save.isPending}>
              Batal
            </Button>
            <Button onClick={() => save.mutate(form)} disabled={!valid || save.isPending}>
              {save.isPending ? <Loader2Icon className="animate-spin" /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

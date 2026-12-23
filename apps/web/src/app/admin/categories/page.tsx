'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, FolderTree, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ImageUploader } from '@/components/dashboard/image-uploader';
import { PageHeader } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { Category } from '@/lib/api/types';
import { toast } from '@/lib/toast';
import { slugify } from '@/lib/utils';

function buildTree(flat: Category[]): Category[] {
  if (flat.some((c) => c.children?.length)) return flat; // already a tree
  const byId = new Map(flat.map((c) => [c.id, { ...c, children: [] as Category[] }]));
  const roots: Category[] = [];
  for (const c of byId.values()) {
    const parent = c.parentId ? byId.get(c.parentId) : undefined;
    if (parent) parent.children!.push(c);
    else roots.push(c);
  }
  const sort = (a: Category[]) => {
    a.sort((x, y) => (x.sortOrder ?? 0) - (y.sortOrder ?? 0) || x.name.localeCompare(y.name));
    a.forEach((n) => sort(n.children ?? []));
  };
  sort(roots);
  return roots;
}

type Editing = { cat: Category | null; parentId: string | null };

function CategoryDrawer({ editing, all, onClose }: { editing: Editing; all: Category[]; onClose: () => void }) {
  const qc = useQueryClient();
  const c = editing.cat;
  const [name, setName] = useState(c?.name ?? '');
  const [slug, setSlug] = useState(c?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(!!c);
  const [parentId, setParentId] = useState(c?.parentId ?? editing.parentId ?? '');
  const [image, setImage] = useState(c?.imageUrl ? [{ url: c.imageUrl, alt: '' }] : []);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), slug: slug.trim() || slugify(name), parentId: parentId || null, imageUrl: image[0]?.url ?? null };
      return c ? adminApi.updateCategory(c.id, body) : adminApi.createCategory({ ...body, sortOrder: 0 });
    },
    onSuccess: () => {
      toast.success('Category saved.');
      void qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
      void qc.invalidateQueries({ queryKey: ['categories'] });
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={c ? `Edit ${c.name}` : 'New category'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={m.isPending}
            onClick={() => {
              if (name.trim().length < 2) {
                setError('Enter a category name.');
                return;
              }
              m.mutate();
            }}
          >
            Save category
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="danger" live>
            {error}
          </Alert>
        ) : null}
        <Input
          label="Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
        <Input
          label="Slug"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(slugify(e.target.value));
          }}
          className="font-mono"
        />
        <Select
          label="Parent"
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          placeholder="None (top level)"
          options={all.filter((x) => x.id !== c?.id).map((x) => ({ value: x.id, label: x.name }))}
        />
        <div>
          <p className="mb-2 text-sm font-medium">Image</p>
          <ImageUploader kind="banner" single value={image} onChange={setImage} label="Category image" minEdge={900} aspect="aspect-category" />
        </div>
      </div>
    </Drawer>
  );
}

export default function AdminCategoriesPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin', 'categories'], queryFn: adminApi.categories });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const flat = data ?? [];
  const tree = buildTree(flat);
  const flatAll = (nodes: Category[]): Category[] => nodes.flatMap((n) => [n, ...flatAll(n.children ?? [])]);
  const all = flatAll(tree);

  const move = useMutation({
    mutationFn: async ({ siblings, i, dir }: { siblings: Category[]; i: number; dir: -1 | 1 }) => {
      const j = i + dir;
      const a = siblings[i]!;
      const b = siblings[j]!;
      await Promise.all([adminApi.updateCategory(a.id, { sortOrder: j * 10 }), adminApi.updateCategory(b.id, { sortOrder: i * 10 })]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'categories'] }),
    onError: (e) => toast.error("Couldn't reorder", { body: errorMessage(e) }),
  });
  const del = useMutation({
    mutationFn: (c: Category) => adminApi.deleteCategory(c.id),
    onSuccess: () => {
      toast.info('Category deleted.');
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: (e) => toast.error("Couldn't delete category", { body: errorMessage(e) }),
  });

  const renderNodes = (nodes: Category[], depth = 0) => (
    <ul className={depth ? 'ml-6 border-l border-line pl-3' : 'divide-y divide-line rounded-lg border border-line bg-surface'}>
      {nodes.map((c, i) => (
        <li key={c.id} className={depth ? 'py-1' : 'p-2'}>
          <div className="flex items-center gap-3">
            <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
              <SmartImage src={c.imageUrl} alt="" fill sizes="40px" className="object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{c.name}</span>
              <span className="block font-mono text-xs text-fg-muted">
                /{c.slug} · {c.productCount ?? 0} products
              </span>
            </span>
            <span className="flex">
              <Button variant="ghost" size="icon" aria-label={`Move ${c.name} up`} disabled={i === 0 || move.isPending} onClick={() => move.mutate({ siblings: nodes, i, dir: -1 })}>
                <ArrowUp className="size-4" aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Move ${c.name} down`} disabled={i === nodes.length - 1 || move.isPending} onClick={() => move.mutate({ siblings: nodes, i, dir: 1 })}>
                <ArrowDown className="size-4" aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setEditing({ cat: c, parentId: c.parentId ?? null })}>
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Add child category to ${c.name}`} onClick={() => setEditing({ cat: null, parentId: c.id })}>
                <Plus className="size-4" aria-hidden="true" />
              </Button>
              <Button variant="danger-ghost" size="icon" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </span>
          </div>
          {c.children?.length ? renderNodes(c.children, depth + 1) : null}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title="Categories"
        actions={
          <Button onClick={() => setEditing({ cat: null, parentId: null })}>
            <Plus className="size-4" aria-hidden="true" /> New category
          </Button>
        }
      />
      {isLoading ? (
        <TableSkeleton rows={8} cols={2} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load categories.
        </Alert>
      ) : tree.length ? (
        renderNodes(tree)
      ) : (
        <EmptyState icon={FolderTree} title="No categories yet" action={<Button onClick={() => setEditing({ cat: null, parentId: null })}>New category</Button>} />
      )}
      {editing ? <CategoryDrawer editing={editing} all={all} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description={
          deleting?.productCount
            ? `Move ${deleting.productCount} products first — categories with products can't be deleted.`
            : 'This category will be removed from the storefront.'
        }
        confirmLabel="Delete category"
        loading={del.isPending}
        onConfirm={() => {
          if (deleting?.productCount) {
            setDeleting(null);
            return;
          }
          if (deleting) del.mutate(deleting);
        }}
      />
    </>
  );
}

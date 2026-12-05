import Link from "next/link";
import { notFound } from "next/navigation";
import { updateProductAction } from "@/app/app/actions";
import { ProductForm } from "@/components/app/product-form";
import { Card, CardBody, PageHeader } from "@/components/ui/display";
import { requirePremium, roleOf } from "@/lib/session";
import { canEdit, getVisibleProduct } from "@/services/catalog";

export const metadata = { title: "Modifier un produit" };

export default async function EditProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user } = await requirePremium(`/app/produits/${slug}/modifier`);
  const product = await getVisibleProduct(user.id, slug);
  if (!product || !canEdit({ id: user.id, role: roleOf(user) }, product.ownerId)) notFound();
  return (
    <>
      <PageHeader
        title={`Modifier ${product.name}`}
        description="Le score est recalculé après l’enregistrement si les points de vigilance changent."
        actions={
          <Link href={`/app/produits/${product.slug}`} className="text-sm text-link hover:underline">
            Retour à la fiche
          </Link>
        }
      />
      <Card>
        <CardBody className="py-5">
          <ProductForm
            action={updateProductAction.bind(null, product.id)}
            submitLabel="Enregistrer les modifications"
            defaults={{
              name: product.name,
              category: product.category,
              description: product.description,
              searchQuery: product.searchQuery,
              wikipediaArticle: product.wikipediaArticle,
              riskFlags: product.riskFlags,
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}

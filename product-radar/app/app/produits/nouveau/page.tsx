import Link from "next/link";
import { createProductAction } from "@/app/app/actions";
import { ProductForm } from "@/components/app/product-form";
import { Card, CardBody, PageHeader } from "@/components/ui/display";
import { isAdmin, requirePremium } from "@/lib/session";

export const metadata = { title: "Ajouter un produit" };

export default async function NewProductPage() {
  const { user } = await requirePremium("/app/produits/nouveau");
  return (
    <>
      <PageHeader
        title="Ajouter un produit"
        description="La fiche reste privée. Son score se calcule dès que des relevés ou des offres concurrentes y sont ajoutés."
        actions={
          <Link href="/app/produits" className="text-sm text-link hover:underline">
            Retour aux produits
          </Link>
        }
      />
      <Card>
        <CardBody className="py-5">
          <ProductForm action={createProductAction} submitLabel="Créer la fiche" allowCatalog={isAdmin(user)} />
        </CardBody>
      </Card>
    </>
  );
}

import React from 'react';
import { notFound } from 'next/navigation';
import { getStoreConfig } from '@/lib/data-engine';
import ProductDetailClient from '@/components/store/ProductDetailClient';

export const dynamic = 'force-dynamic';

interface ProductPageProps {
  params: Promise<{ id: string }>;
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { id } = await params;
  const config = await getStoreConfig();
  const product = config.products.find((p) => p.id === id);

  if (!product) {
    notFound();
  }

  const relatedProducts = config.products.filter((p) => p.id !== product.id);

  return (
    <ProductDetailClient
      product={product}
      config={config}
      relatedProducts={relatedProducts}
    />
  );
}

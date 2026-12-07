'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth-context';
import { apiFetch, safeJson } from '@/lib/api';
import { toast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useCartModal } from '@/components/ui/AddToCartModal';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import ProductInfo, { ProductDisplay, ProductVariant } from './ProductInfo';
import RelatedProducts, { FpGrowthProduct, RelatedProduct } from './RelatedProducts';
import ReviewSection, { Review } from './ReviewSection';

interface DetailClientProps {
  product: ProductDisplay;
  initialReviews: Review[];
  fpGrowthProducts: FpGrowthProduct[];
  fallbackProducts: RelatedProduct[];
  recommendationSource: string;
}

export default function DetailClient({ product, initialReviews, fpGrowthProducts, fallbackProducts, recommendationSource }: DetailClientProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const confirm = useConfirm();
  const showCartModal = useCartModal();

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(product?.variants?.[0] || null);
  const [qty, setQty] = useState(1);
  const [isAddingToCart, setIsAddingToCart] = useState(false);

  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [reviewVariantId, setReviewVariantId] = useState<string>(product?.variants?.[0]?.id || '');
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const { user: authUser } = useAuth();
  const currentUser = authUser
    ? {
        id: authUser.id,
        nama_user: authUser.nama_user || authUser.email?.split('@')[0] || 'Pelanggan',
        email: authUser.email || '',
        role: authUser.role,
      }
    : null;

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  const handleAddToCart = async () => {
    if (isAddingToCart) return;
    if (qty === 0) return toast.add({ type: 'error', title: 'Tentukan jumlah barang dulu ya' });
    if (!selectedVariant) return toast.add({ type: 'error', title: 'Silakan pilih varian produk' });

    const batasStok = (selectedVariant as ProductVariant & { stok?: number }).stok || 0;

    if (batasStok === 0) {
      return toast.add({ type: 'error', title: 'Stok untuk ukuran ini sedang kosong' });
    }
    if (qty > batasStok) {
      return toast.add({ type: 'error', title: `Stok tersisa hanya ${batasStok} pcs` });
    }
    if (!currentUser) {
      const goLogin = await confirm({
        title: 'Belum Login',
        description: 'Silakan login terlebih dahulu untuk menambahkan produk ke keranjang.',
        confirmLabel: 'Login',
        cancelLabel: 'Nanti',
      });
      if (goLogin) router.push('/login');
      return;
    }

    setIsAddingToCart(true);
    try {
      const res = await apiFetch('/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variant_id: selectedVariant.id,
          qty,
        }),
      });
      const result = await safeJson<{ success?: boolean; error?: string; message?: string }>(res);
      if (!res.ok) {
        throw new Error(result.error || result.message || 'Gagal menambahkan produk ke keranjang.');
      }

      await queryClient.invalidateQueries({ queryKey: ['cart'] });
      await queryClient.invalidateQueries({ queryKey: ['cartCount'] });
      showCartModal({
        productName: product.nama_produk,
        variant: selectedVariant.ukuran || 'Reguler',
        qty,
        price: Number(selectedVariant.price),
        image: selectedVariant.img || product.variants?.[0]?.img || '/placeholder.png',
      });
      setQty(1);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.';
      toast.add({ type: 'error', title: message });
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingReview || !currentUser || !reviewVariantId || !newComment.trim()) return;

    setIsSubmittingReview(true);
    try {
      const res = await apiFetch(`/products/${product.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          varian_id: reviewVariantId || undefined,
          rating: newRating,
          comment: newComment.trim(),
        }),
      });
      const result = await safeJson<{ data?: Review; error?: string; message?: string }>(res);
      if (!res.ok) {
        if (res.status === 409) {
          toast.add({ type: 'error', title: result.message || 'Anda sudah memberikan ulasan untuk produk ini.' });
          setIsSubmittingReview(false);
          return;
        }
        throw new Error(result.error || result.message || 'Terjadi kesalahan saat mengirim ulasan.');
      }
      if (result.data) {
        setReviews((current) => [result.data as Review, ...current]);
        setNewComment('');
        setNewRating(5);
        toast.add({ type: 'success', title: 'Ulasan berhasil dikirim' });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat mengirim ulasan.';
      toast.add({ type: 'error', title: message });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleSubmitReply = async (reviewId: string) => {
    if (isSubmittingReply) return;
    const text = replyText.trim();
    if (!text) return;
    if (!currentUser) return toast.add({ type: 'error', title: 'Silakan login terlebih dahulu' });
    const normalizedRole = currentUser.role?.toLowerCase();
    if (normalizedRole !== 'admin' && normalizedRole !== 'owner') {
      return toast.add({ type: 'error', title: 'Anda tidak memiliki akses' });
    }

    setIsSubmittingReply(true);
    try {
      const res = await apiFetch(`/reviews/${reviewId}/reply`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reply: text }),
      });
      const result = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(result.error || result.message || 'Gagal menyimpan balasan.');

      setReviews((current) => current.map((review) => (review.id === reviewId ? { ...review, reply: text } : review)));
      setReplyText('');
      setReplyingTo(null);
      toast.add({ type: 'success', title: 'Balasan berhasil disimpan' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menyimpan balasan.';
      toast.add({ type: 'error', title: message });
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (deletingReviewId) return;
    const confirmed = await confirm({
      title: 'Hapus Ulasan?',
      description: 'Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: 'Hapus',
      variant: 'danger',
    });
    if (!confirmed) return;

    setDeletingReviewId(reviewId);
    try {
      const res = await apiFetch(`/reviews/${reviewId}`, { method: 'DELETE' });
      const result = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(result.error || result.message || 'Gagal menghapus ulasan.');

      setReviews((current) => current.filter((review) => review.id !== reviewId));
      toast.add({ type: 'success', title: 'Ulasan berhasil dihapus' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menghapus ulasan.';
      toast.add({ type: 'error', title: message });
    } finally {
      setDeletingReviewId(null);
    }
  };

  const averageRating = reviews.length > 0
    ? (reviews.reduce((acc, curr) => acc + curr.rating, 0) / reviews.length).toFixed(1)
    : '0';

  const hasReviewedCurrentVariant = reviews.some(
    (review) => review.user_id === currentUser?.id
  );

  return (
    <>
      <Breadcrumbs items={[
        { label: 'Produk', href: '/#shop' },
        { label: product.nama_produk },
      ]} />
      <ProductInfo
        product={product}
        selectedVariant={selectedVariant}
        setSelectedVariant={setSelectedVariant}
        setReviewVariantId={setReviewVariantId}
        qty={qty}
        setQty={setQty}
        isAddingToCart={isAddingToCart}
        handleAddToCart={handleAddToCart}
        averageRating={averageRating}
        reviewCount={reviews.length}
      />
      <hr className="mb-16 border-gray-100" />
      <ReviewSection
        currentUser={currentUser}
        product={product}
        reviews={reviews}
        reviewVariantId={reviewVariantId}
        setReviewVariantId={setReviewVariantId}
        hasReviewedCurrentVariant={hasReviewedCurrentVariant}
        newRating={newRating}
        setNewRating={setNewRating}
        newComment={newComment}
        setNewComment={setNewComment}
        isSubmittingReview={isSubmittingReview}
        handleSubmitReview={handleSubmitReview}
        handleDeleteReview={handleDeleteReview}
        deletingReviewId={deletingReviewId}
        replyingTo={replyingTo}
        setReplyingTo={setReplyingTo}
        replyText={replyText}
        setReplyText={setReplyText}
        handleSubmitReply={handleSubmitReply}
        isSubmittingReply={isSubmittingReply}
      />
      <RelatedProducts
        fpGrowthProducts={fpGrowthProducts}
        fallbackProducts={fallbackProducts}
        recommendationSource={recommendationSource}
        currentProductName={product.nama_produk}
      />
    </>
  );
}

"use client"

import { useEffect, useState } from "react";
import Link from "next/link";
import { type ProductData } from "@/types/product";
import { type FavoriteData } from "@/app/api/favorites/route";
import Image from "next/image";
import { useCart } from "@/hooks/useCart";


export default function FavoritesPage() {
  const [products, setProducts] = useState<ProductData[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const { addItem, isInCart } = useCart();


  // 初期表示時にお気に入りデータを取得
  useEffect(() => {
    async function loadFavorites() {
      try {
        const res = await fetch("/api/favorites");

        if (!res.ok) {
          setErrorMessage("お気に入り一覧の取得に失敗しました。");
          return;
        }

        const data: FavoriteData[] = await res.json();

        const products = await Promise.all(
          data.map(async ({ productId }) => {
            const productResponse = await fetch(`/api/products/${productId}`);
            if (!productResponse.ok) {
              throw new Error(`商品ID ${productId} の情報を取得できませんでした。`);
            }
            return await productResponse.json() as ProductData;
          })
        );

        setProducts(products);

      } catch (err) {
        console.error(err);
        setErrorMessage("通信エラーが発生しました。");
      } finally {
        setLoading(false);
      }
    };

    loadFavorites();
  }, []);



  if (loading) return <div className="text-center py-12 text-gray-600 text-lg">お気に入りデータを読み込み中です...</div>;
  if (errorMessage) return <p className="text-center py-12 text-red-600">{errorMessage}</p>;
  if (products.length === 0) return <p className="text-center py-12 text-gray-500">お気に入りはありません。</p>;

  const handleRemoveFavorite = async (id: number) => {
    if (!window.confirm("本当にお気に入りから削除しますか?")) {
      return;
    }

    setErrorMessage("");

    try {
      const res = await fetch(`/api/favorites/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setErrorMessage("お気に入り削除に失敗しました。")
        return;
      }
      setProducts((currentProducts) => {
        return currentProducts.filter((product) => product.id !== id)
      });
    } catch (error) {
      setErrorMessage("お気に入り削除に失敗しました。")
      return;
    }
  };

  return (
    <div className="my-4">
      <Link href="/account" className="text-indigo-600 hover:underline">
        ← マイページに戻る
      </Link>
      <h1 className="my-8 text-2xl font-bold">お気に入り商品一覧</h1>
      <ul className="space-y-4">
        {products.map((product) => {
          const id = product.id;
          const inCart = isInCart(id.toString());
          const name = product.name;
          const price = product.price;
          const imageSrc = product.image_url
            ? `/uploads/${product.image_url}`
            : "/images/no-image.jpg";
          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-4 rounded border border-gray-200 p-4"
            >
              <Link href={`/products/${id}`} aria-label={`${product.name}の商品詳細`}>
                <Image
                  src={imageSrc}
                  alt={product.name}
                  width={120}
                  height={120}
                  className="h-[120px] w-[120px] object-contain"
                />
              </Link>

              <div className="min-w-48 flex-1">
                <h2 className="text-lg font-semibold">{product.name}</h2>
                <p className="font-bold text-indigo-600">
                  ¥{product.price.toLocaleString()}（税込）
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button className="rounded border border-indigo-500 px-4 py-2 text-indigo-600 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-white"
                  type="button"
                  disabled={inCart}
                  onClick={() => addItem(
                    {
                      id: id.toString(),
                      title: name,
                      price,
                      imageUrl: product.image_url ?? undefined
                    }
                  )}

                >
                  {inCart ? "追加済み" : "カートに追加"}
                </button>

                <button
                  type="button"
                  onClick={() => handleRemoveFavorite(id)}
                  className="rounded border border-red-500 px-4 py-2 text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  お気に入り解除
                </button>
              </div>
            </li>

          );
        }
        )
        }
      </ul>
    </div >
  );
}
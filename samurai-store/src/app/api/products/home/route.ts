import { NextResponse } from "next/server";
import { postgresClient } from "@/lib/db";
import { type ProductData } from "@/types/product";

// 商品データの型定義
type Product = Pick<ProductData, "id" | "name" | "price" | "image_url" | "review_avg" | "review_count">;

// トップページ専用の商品データ取得
export async function GET() {
  try {
    // 各セクションに対するSELECT文を並行処理で実施
    const [pickUp, newArrival, hotItems] = await Promise.all([
      postgresClient<Product[]>`
        SELECT id, name, price, image_url
        FROM products
        ORDER BY sales_count DESC
        LIMIT 3
      `,
      postgresClient<Product[]>`
        SELECT
          p.id,
          p.name,
          p.price,
          p.image_url,
          COALESCE(ROUND(AVG(r.score)::numeric, 1), 0)::float8 AS review_avg,
          COUNT(r.id)::int AS review_count
        FROM products AS p
        LEFT JOIN reviews AS r ON r.product_id = p.id
        GROUP BY p.id
        ORDER BY p.created_at DESC
        LIMIT 4
      `,
      postgresClient<Product[]>`
         SELECT
          p.id,
          p.name,
          p.price,
          p.image_url,
          COALESCE(ROUND(AVG(r.score)::numeric, 1), 0)::float8 AS review_avg,
          COUNT(r.id)::int AS review_count
        FROM products AS p
        LEFT JOIN reviews AS r ON r.product_id = p.id
        WHERE p.is_featured = 1
        GROUP BY p.id
        ORDER BY RANDOM()
        LIMIT 4
      `
    ]);

    // 取得したデータを返却
    return NextResponse.json({ pickUp, newArrival, hotItems });
  } catch (error) {
    console.error("トップページ商品取得エラー：", error);
    return NextResponse.json({ message: "サーバーエラーが発生しました。" }, { status: 500 });
  }
}
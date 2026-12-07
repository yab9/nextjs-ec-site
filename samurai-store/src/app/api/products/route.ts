import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { writeFile } from "fs/promises";
import { postgresClient } from "@/lib/db";
import { type ProductData } from "@/types/product";

type Product = Omit<ProductData, "description">;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // クエリパラメータからpageとperPageを取得
    let page = Number(searchParams.get("page")) || 1;
    let perPage = Number(searchParams.get("perPage")) || 16;

    // 最小値・最大値を超えている場合は補正
    page = Math.max(1, Math.min(page, 1000)); // ページ番号は1から100まで
    perPage = Math.max(1, Math.min(perPage, 100)); // 1ページあたりの件数は1から100まで

    // オフセット（スキップする件数）を計算
    const offset = (page - 1) * perPage;

    // クエリパラメータから並べ替え条件を取得
    const sort = searchParams.get("sort") ?? "mew";

    // クエリパラメータから検索キーワードを取得
    const keyword = searchParams.get("keyword")?.trim() || "";

    const whereClause = () =>
      keyword
        ? postgresClient`WHERE (p.name ILIKE ${`%${keyword}%`} OR p.description ILIKE ${`%${keyword}%`})`
        : postgresClient``;
    const orderClause =
      sort === "priceAsc"
        ? postgresClient`p.price ASC`
        : postgresClient`p.created_at DESC`;

    // 2つのデータベース操作を並行処理で実施
    const [products, totalItemsResult] = await Promise.all([
      // LIMITとOFFSETを使い、現在のページに表示する商品データだけを取得
      postgresClient<Product[]>`
        SELECT
          p.id,
          p.name,
          p.price,
          p.stock,
          p.image_url,
          p.updated_at,
          COALESCE(ROUND(AVG(r.score)::numeric, 1), 0)::float8 AS review_avg,
          COUNT(r.id)::int AS review_count
        FROM products AS p
        LEFT JOIN reviews AS r ON p.id = r.product_id
        ${whereClause()}
        GROUP BY
          p.id, p.name, p.price, p.stock, p.image_url, p.updated_at
        ORDER BY ${orderClause}
        LIMIT ${perPage}
        OFFSET ${offset}
      `,
      // フィルタリング条件に合致する商品データの全件数を取得
      postgresClient<{ count: number }[]>`
        SELECT COUNT(*)::int AS count
        FROM products AS p
        ${whereClause()}
      `
    ]);

    // 全件数を扱いやすい変数に取得
    const totalItems = totalItemsResult[0].count;

    // 総ページ数を計算
    const totalPages = Math.max(1, Math.ceil(totalItems / perPage));

    // 取得した商品データとページネーション情報を返す
    return NextResponse.json({
      products,
      pagination: { currentPage: page, perPage, totalItems, totalPages }
    });

  } catch (error) {
    console.error("商品取得エラー:", error);
    return NextResponse.json({ error: "サーバーエラーが発生しました。" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const name = formData.get("name")?.toString().trim() || "";
    const file = formData.get("imageFile") as File;
    const description = formData.get("description")?.toString().trim() || "商品の説明がありません。";
    const price = Number(formData.get("price"));
    const stock = Number(formData.get("stock"));
    const isFeatured = formData.get("isFeatured") === "on";

    if (!name.trim() || !file || isNaN(price) || isNaN(stock)) {
      return NextResponse.json({ message: "必須項目が不足しています。" }, { status: 400 });
    }
    const ext = file.name.split(".").pop();
    if (!ext || !["jpg", "jpeg", "png"].includes(ext.toLowerCase())) {
      return NextResponse.json({ message: "対応していないファイル形式です。" }, { status: 400 });
    }

    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 10000);
    const fileName = `${timestamp}_${random}.${ext}`;

    const filePath = path.join(process.cwd(), "public/uploads", fileName);

    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(filePath, buffer);

    await postgresClient`
      INSERT INTO products (name, image_url, description, price, stock, is_featured)
      VALUES (${name}, ${fileName}, ${description}, ${price}, ${stock}, ${isFeatured ? 1 : 0})
    `;

    return NextResponse.json({ message: "商品を登録しました。" }, { status: 201 });
  } catch (error) {
    console.error("商品登録エラー", error);
    return NextResponse.json({ message: "サーバーエラーが発生しました。" }, { status: 500 });
  }
}
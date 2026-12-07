import { postgresClient } from "@/lib/db";
import { CartItem } from "@/hooks/useCart";

// 注文ステータス
type OrderStatus = "未処理" | "処理中" | "出荷済み" | "完了" | "キャンセル" | "返金済み";
// 決済ステータス
type PaymentStatus = "未決済" | "決済処理中" | "決済成功" | "決済失敗" | "返金処理中" | "返金済み";

// 注文確定前の在庫チェック
export async function checkStock(cartItems: CartItem[]): Promise<string[]> {
  // 不足商品リスト
  const shortageItems: string[] = [];

  // すべてのアイテムを順番にチェック
  for (const item of cartItems) {
    const result = await postgresClient<{ name: string; stock: number }[]>`
      SELECT name, stock FROM products WHERE id = ${item.id} LIMIT 1
    `;
    const product = result[0];
    // 商品が存在しない、または在庫不足なら不足商品リストに追加
    if (!product || (product.stock ?? 0) < item.quantity) {
      shortageItems.push(product?.name || `ID:${item.id}`);
    }
  }

  // 不足商品リストを返す（なければ空配列）
  return shortageItems;
}

// 注文データを新規登録
export async function createOrder(userId: number, cartItems: CartItem[], address: string, totalPrice: number): Promise<number> {
  if (!Array.isArray(cartItems) || cartItems.length === 0) throw new Error("カートが空です。");
  if (!address?.trim()) throw new Error("配送先が未入力です。");
  if (isNaN(totalPrice) || totalPrice <= 0) throw new Error("合計金額が不正です。");

  return postgresClient.begin(async (transaction) => {
    const [order] = await transaction<{ id: number }[]>`
      INSERT INTO orders (user_id, total_price, status, payment_status, shipping_address)
      VALUES (${userId}, ${totalPrice}, '未処理', '未決済', ${address})
      RETURNING id
    `;

    if (!order) throw new Error("注文登録に失敗しました。");

    for (const product of cartItems) {
      await transaction`
        INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price)
        VALUES (${order.id}, ${product.id}, ${product.title}, ${product.quantity}, ${product.price})
      `;
    }

    return order.id;
  });
}

// 指定IDの注文データを更新
export async function updateOrder(userId: number, orderId: number, status?: OrderStatus, paymentStatus?: PaymentStatus) {
  if (!userId) throw new Error("認証されていません。");
  if (!orderId) throw new Error("注文IDが必要です。");

  if (!status && !paymentStatus) return;

  await postgresClient.begin(async (transaction) => {
    const updates = transaction`, `.join([
      status && transaction`status = ${status}`,
      paymentStatus && transaction`payment_status = ${paymentStatus}`,
    ]);

    const result = await transaction<{ id: number }[]>`
      UPDATE orders
      SET ${updates}
      WHERE id = ${orderId}
        AND user_id = ${userId}
        AND payment_status <> ${"決済成功"}
      RETURNING id
    `;

    // 決済成功かつ注文データ更新成功なら商品の在庫数と販売数を更新
    if (paymentStatus === "決済成功" && result.length > 0) {
      const orderItems = await transaction<{ product_id: number; quantity: number }[]>`
        SELECT product_id, quantity FROM order_items WHERE order_id = ${orderId}
      `;

      for (const item of orderItems) {
        await transaction`
          UPDATE products
          SET stock = stock - ${item.quantity},
              sales_count = sales_count + ${item.quantity},
              updated_at = NOW()
          WHERE id = ${item.product_id}
        `;
      }
    }
  });
}
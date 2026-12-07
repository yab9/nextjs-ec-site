'use client'; // クライアント（ブラウザ）側で動作

import { useRouter, usePathname } from 'next/navigation';
import { useState } from 'react';

export type FavoriteControlsProps = {
  productId: number;
  loggedIn: boolean;
  isFavorite: boolean;
};

export default function FavoriteControls({ productId, loggedIn, isFavorite }: FavoriteControlsProps) {
  const router = useRouter();
  const pathname = usePathname(); // 現在のパスを取得

  const [favorite, setFavorite] = useState(isFavorite); // お気に入り登録状況
  const [submitting, setSubmitting] = useState(false); // 送信中フラグ
  const [errorMessage, setErrorMessage] = useState(''); // エラーメッセージ

  const handleSubmitFavorite = async () => {
    setErrorMessage('');

    if (!loggedIn) {
      setErrorMessage('お気に入り登録にはログインが必要です。');
      return;
    }

    // 投稿中に表示更新
    setSubmitting(true);

    try { // レビュー登録APIにPOSTリクエストを送信
      if (!favorite) {
        const res = await fetch(`/api/favorites`, {
          method: 'POST',
          body: JSON.stringify({ productId }),
          headers: { 'Content-Type': 'application/json' }
        })
        if (res.ok) {
          setFavorite(!favorite);
        } else {
          setErrorMessage('追加に失敗しました');
          return;
        }
      } else {
        const res = await fetch(`/api/favorites/${productId}`, {
          method: 'DELETE',
        })
        if (res.ok) {
          setFavorite(!favorite);
        } else {
          setErrorMessage('解除に失敗しました');
          return;
        }
      }


    } catch {
      setErrorMessage('通信エラーが発生しました。');
    } finally {
      setSubmitting(false);
    }
  };



  // 未ログイン時のボタンクリックハンドラ
  const handleLoginRedirect = () => {
    // 現在のページURLをリダイレクト先に設定
    const redirectUrl = encodeURIComponent(pathname);
    router.push(`/login?redirect=${redirectUrl}`); // ログインページへ遷移
  };

  return (
    <div>
      <h2 className="mt-2">お気に入り登録</h2>
      {!loggedIn ? (
        <div className="text-center py-4">
          <p className="text-gray-600 mb-4">お気に入り登録にはログインが必要です。</p>
          <button
            onClick={handleLoginRedirect}
            className="bg-indigo-500 hover:bg-indigo-600 text-white py-2 px-6 rounded-md shadow-md"
          >
            ログインしてお気に入り登録
          </button>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="score" className="block text-gray-700 font-semibold mb-2">評価</label>
            <div className="flex text-2xl text-yellow-500">
              {
                <button
                  disabled={submitting}
                  onClick={() => handleSubmitFavorite()}
                  style={{ fontFamily: 'sans-serif' }}
                >
                  {favorite ? '♥お気に入り解除' : '♡ お気に入り追加'}
                </button>
              }
            </div>
          </div>

          <div>
            <label htmlFor="content" className="block text-gray-700 font-semibold mb-2">コメント</label>
            {errorMessage && <p className="text-red-500">{errorMessage}</p>}
          </div>
        </>

      )}
    </div>
  );
}
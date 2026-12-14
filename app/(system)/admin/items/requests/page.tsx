"use client";

import { fetchAllRows } from "@/lib/fetchAllRows";


import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { createSignedUrlMap } from "@/lib/storageSignedUrls";
import { hasRole } from "@/app/types/auth";
import BackButton from "@/app/components/BackButton";
import { sendPushNotification } from "@/lib/sendPushNotification";
import { getJapanDate } from "@/lib/japanDate";

type ItemRequest = {
  id: string;
  item_id: string;
  user_name: string;
  start_date: string;
  return_due_date: string | null;
  status: string;
  return_photo_url: string | null;
  return_photo_path: string | null;
  items: {
    item_name: string;
    item_type: string;
    classification: string | null;
    model_number: string | null;
    location: string | null;
  } | null;
};

export default function ItemRequestsAdminPage() {
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const getCurrentOrganization = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
  
    if (!token) return null;
  
    const res = await fetch("/api/current-organization", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  
    const result = await res.json();
  
    if (!res.ok) return null;
  
    return result.organizationId as string | null;
  };

  const fetchRequests = async () => {
    const { data: userData } = await supabase.auth.getUser();
    const currentOrganizationId = await getCurrentOrganization();

if (!currentOrganizationId) {
  alert("会社情報が取得できません");
  return;
}
  
    if (!userData.user) {
      window.location.href = "/login";
      return;
    }
  
    const { data: employee } = await supabase
      .from("employees")
      .select("role")
      .eq("auth_user_id", userData.user.id)
      .single();
  
    if (!employee || !hasRole(employee.role, "admin")) {
      window.location.href = "/home";
      return;
    }
  
    const { data, error } = await fetchAllRows((pageFrom, pageTo) => supabase
      .from("item_requests")
      .select(`
        id,
        item_id,
        user_name,
        start_date,
        return_due_date,
        status,
        return_photo_path,
        items (
          item_name,
          item_type,
          classification,
          model_number,
          location
        )
      `)
      .eq("organization_id", currentOrganizationId)
      .in("status", ["pending", "approved", "return_requested"])
      .order("created_at", { ascending: false })
.order("id", { ascending: true }).range(pageFrom, pageTo));

    if (error) {
      alert("申請取得失敗: " + error.message);
      return;
    }

    const requestData = data ?? [];

const signedUrlMap = await createSignedUrlMap(
  "item-return-photos",
  requestData.map((request) => request.return_photo_path)
);

setRequests(
  requestData.map((request) => ({
    ...request,
    return_photo_url: request.return_photo_path
      ? signedUrlMap[request.return_photo_path] ?? null
      : null,
    items: request.items?.[0] ?? null,
  }))
);
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const approveRequest = async (request: ItemRequest) => {
    const currentOrganizationId = await getCurrentOrganization();

if (!currentOrganizationId) {
  alert("会社情報が取得できません");
  return;
}
    const { error: requestError } = await supabase
      .from("item_requests")
      .update({
        status: "approved",
        approved_at: new Date().toISOString(),
      })
      .eq("organization_id", currentOrganizationId)
      .eq("id", request.id);

    if (requestError) {
      alert("承認失敗: " + requestError.message);
      return;
    }

    const { error: itemError } = await supabase
      .from("items")
      .update({
        status: "貸出中",
      })
      .eq("organization_id", currentOrganizationId)
      .eq("id", request.item_id);

    if (itemError) {
      alert("物品状態更新失敗: " + itemError.message);
      return;
    }

    await supabase.from("item_histories").insert({
      organization_id: currentOrganizationId,
      item_id: request.item_id,
      request_id: request.id,
      user_name: request.user_name,
      action_type: "approved",
    });

    alert("承認しました");
    fetchRequests();
  };

  const rejectRequest = async (request: ItemRequest) => {
    const confirmed = window.confirm(
      `「${request.items?.item_name ?? "物品"}」の申請を却下しますか？`
    );
  
    if (!confirmed) return;
  
    const currentOrganizationId = await getCurrentOrganization();
  
    if (!currentOrganizationId) {
      alert("会社情報が取得できません");
      return;
    }
  
    const { error: requestError } = await supabase
      .from("item_requests")
      .update({
        status: "rejected",
      })
      .eq("organization_id", currentOrganizationId)
      .eq("id", request.id)
      .eq("status", "pending");
  
    if (requestError) {
      alert("却下処理失敗: " + requestError.message);
      return;
    }
  
    const { error: itemError } = await supabase
      .from("items")
      .update({
        status: "保管中",
      })
      .eq("organization_id", currentOrganizationId)
      .eq("id", request.item_id)
      .eq("status", "申請中");
  
    if (itemError) {
      alert("物品状態更新失敗: " + itemError.message);
      return;
    }
  
    const { error: historyError } = await supabase
      .from("item_histories")
      .insert({
        organization_id: currentOrganizationId,
        item_id: request.item_id,
        request_id: request.id,
        user_name: request.user_name,
        action_type: "rejected",
      });
  
      if (historyError) {
        console.error("却下履歴登録失敗:", historyError);
      }
      
      const notificationMessage = `「${
        request.items?.item_name ?? "物品"
      }」の使用申請が却下されました`;
      
      const { error: notificationError } = await supabase
        .from("notifications")
        .insert({
          organization_id: currentOrganizationId,
          employee_name: request.user_name,
          title: "物品使用申請が却下されました",
          message: notificationMessage,
          link_url: "/items/request",
          is_read: false,
        });
      
      if (notificationError) {
        console.error("却下通知登録失敗:", notificationError);
      }
      
      try {
        const pushResult = await sendPushNotification({
          organizationId: currentOrganizationId,
          employeeName: request.user_name,
          title: "物品使用申請が却下されました",
          message: notificationMessage,
          url: "/items/request",
        });

        if (!pushResult.success) {
          console.error(
            "却下Push送信失敗:",
            pushResult.message ?? "送信失敗"
          );
        }
      } catch (error) {
        console.error("却下Push送信エラー:", error);
      }
      
      alert("申請を却下しました");
      await fetchRequests();
  };

  const confirmReturn = async (request: ItemRequest) => {
    const currentOrganizationId = await getCurrentOrganization();

if (!currentOrganizationId) {
  alert("会社情報が取得できません");
  return;
}
    const { error: requestError } = await supabase
      .from("item_requests")
      .update({
        status: "returned",
        returned_at: new Date().toISOString(),
      })
      .eq("organization_id", currentOrganizationId)
      .eq("id", request.id);

    if (requestError) {
      alert("返却確認失敗: " + requestError.message);
      return;
    }

    const { error: itemError } = await supabase
      .from("items")
      .update({
        status: "保管中",
      })
      .eq("organization_id", currentOrganizationId)
      .eq("id", request.item_id);

    if (itemError) {
      alert("物品状態更新失敗: " + itemError.message);
      return;
    }

    await supabase.from("item_histories").insert({
      organization_id: currentOrganizationId,
      item_id: request.item_id,
      request_id: request.id,
      user_name: request.user_name,
      action_type: "returned",
      photo_url: request.return_photo_path,
    });

    alert("返却確認しました");
    fetchRequests();
  };

  return (
    <div style={{ padding: 16, maxWidth: 1000, margin: "0 auto" }}>
      <BackButton />
      
      <h1>物品申請確認</h1>

      <div style={{ display: "grid", gap: 12 }}>
        {requests.map((request) => (
          <div
            key={request.id}
            style={{
              backgroundColor: "#fff",
              border: "1px solid #ddd",
              borderRadius: 12,
              padding: 14,
              display: "grid",
              gap: 8,
            }}
          >
            <div style={{ fontWeight: 900, fontSize: 18 }}>
              {request.items?.item_name || "-"}
            </div>

            <div style={{ color: "#555", fontSize: 14 }}>
              {request.items?.item_type || "-"} /{" "}
              {request.items?.classification || "-"} /{" "}
              {request.items?.model_number || "-"}
            </div>

            <div>使用者：{request.user_name}</div>
            <div>管理場所：{request.items?.location || "-"}</div>
            <div>利用開始日：{request.start_date}</div>
            <div>返却予定日：{request.return_due_date || "-"}</div>

            <div
              style={{
                fontWeight: 800,
                color:
                  request.status === "pending"
                    ? "#b45309"
                    : "#2563eb",
              }}
            >
              状態：
              {request.status === "pending"
                ? "使用申請中"
                : request.status === "approved"
                  ? "貸出中"
                  : "返却確認待ち"}
            </div>

            {request.status === "approved" &&
  request.return_due_date &&
  request.return_due_date < getJapanDate() && (
    <p
      style={{
        color: "#b91c1c",
        fontSize: 13,
        fontWeight: 700,
      }}
    >
      返却予定日を過ぎています
    </p>
  )}

            {request.return_photo_url && (
              <a
                href={request.return_photo_url}
                target="_blank"
                rel="noreferrer"
                style={{
                  color: "#2563eb",
                  fontWeight: 800,
                }}
              >
                返却写真を見る
              </a>
            )}

{request.status === "pending" && (
  <div
    style={{
      display: "flex",
      gap: 8,
    }}
  >
    <button
      type="button"
      onClick={() => approveRequest(request)}
      style={{
        ...buttonStyle,
        flex: 1,
      }}
    >
      承認
    </button>

    <button
      type="button"
      onClick={() => rejectRequest(request)}
      style={{
        ...buttonStyle,
        flex: 1,
        backgroundColor: "#dc2626",
      }}
    >
      却下
    </button>
  </div>
)}

            {request.status === "return_requested" && (
              <button
                type="button"
                onClick={() => confirmReturn(request)}
                style={buttonStyle}
              >
                返却確認
              </button>
            )}
          </div>
        ))}

        {requests.length === 0 && (
          <div
            style={{
              backgroundColor: "#fff",
              border: "1px solid #ddd",
              borderRadius: 12,
              padding: 16,
              color: "#666",
            }}
          >
            確認待ちの申請はありません。
          </div>
        )}
      </div>
    </div>
  );
}

const buttonStyle = {
  padding: 12,
  border: "none",
  borderRadius: 8,
  backgroundColor: "#111",
  color: "#fff",
  fontWeight: 800,
  cursor: "pointer",
};
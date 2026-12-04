import React, {useEffect, useRef, useState} from "react";
import {request} from "./api.js";

const roomUrl = `${import.meta.env.BASE_URL}minihome/index.html?moodwave`;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const seasonsByMonth = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];

export function MinihomeReward({day, onOpen}) {
  const [reward, setReward] = useState(null);

  useEffect(() => {
    let open = true;
    request("/me/minihome").then(data => {
      const item = data.rewards?.find(entry => entry.date === day);
      if (open && /^[a-z0-9-]+$/.test(item?.itemId ?? "")) setReward(item);
    }).catch(() => {});
    return () => {open = false;};
  }, [day]);

  const shown = reward?.date === day ? reward : null;
  const season = seasonsByMonth[Number(day.slice(5, 7)) - 1];
  return <section className="surface minihome-reward" aria-label="미니홈피 기록 보상">
    {shown&&<div className="minihome-reward-item" role="status">
      <img src={`${import.meta.env.BASE_URL}minihome/assets/items/${shown.itemId}-${season}.png`} width="48" height="48" alt="" />
      <div><strong>{shown.name?`${shown.name} 받았어요`:"받은 미니홈피 아이템"}</strong><p>미니홈피 보관함에서 방에 놓을 수 있어요.</p></div>
    </div>}
    <button type="button" className="btn secondary" onClick={onOpen}>미니홈피 열기</button>
  </section>;
}

export default function Minihome() {
  const frame = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [payload, setPayload] = useState(null);
  const [failed, setFailed] = useState(false);
  const saving = useRef(Promise.resolve());

  useEffect(() => {
    let open = true;
    request("/me/minihome").then(data => {
      if (open) setPayload(data);
    }).catch(() => {
      if (open) setFailed(true);
    });
    return () => {open = false;};
  }, [attempt]);

  useEffect(() => {
    let open = true;
    const reply = (source, message) => {
      if (open && source === frame.current?.contentWindow) source.postMessage(message, window.location.origin);
    };
    // 방 배치는 계정(서버)에 저장합니다. 빠르게 여러 번 옮겨도 보낸 순서대로 하나씩 저장합니다.
    function saveRoom(source, month, room) {
      saving.current = saving.current.then(async () => {
        let ok = false;
        try {
          await request(`/me/minihome/rooms/${month}`, "PUT", room);
          ok = true;
        } catch {
          // 실패 안내는 미니홈피 화면이 띄웁니다.
        }
        reply(source, {type: "moodwave:minihome-save-result", month, ok});
      });
    }
    async function onMessage(event) {
      const source = frame.current?.contentWindow;
      const {type, month, room} = event.data ?? {};
      if (!source || event.source !== source || event.origin !== window.location.origin) return;
      if (type === "moodwave:minihome-history-request") {
        let months = null;
        try {
          const data = await request("/me/records");
          if (Array.isArray(data.records)) {
            const counts = new Map();
            for (const record of data.records) {
              const recordMonth = record.record_date?.slice(0, 7);
              if (MONTH.test(recordMonth)) counts.set(recordMonth, (counts.get(recordMonth) ?? 0) + 1);
            }
            months = [...counts];
          }
        } catch {
          // The room keeps its saved layouts available if the history lookup fails.
        }
        reply(source, {type: "moodwave:minihome-history", months});
        return;
      }
      if (typeof month !== "string" || !MONTH.test(month)) return;
      if (type === "moodwave:minihome-save-room") {
        if (room && typeof room === "object" && Array.isArray(room.placements)) saveRoom(source, month, room);
        return;
      }
      if (type !== "moodwave:minihome-record-count-request") return;

      let count = null;
      try {
        const data = await request(`/me/records?month=${month}`);
        if (Array.isArray(data.records)) count = data.records.length;
      } catch {
        // 기록 수를 못 불러와도 방과 보상은 그대로 씁니다.
      }
      reply(source, {type: "moodwave:minihome-record-count", month, count});
    }
    window.addEventListener("message", onMessage);
    return () => {
      open = false;
      window.removeEventListener("message", onMessage);
    };
  }, []);

  if (failed) {
    return <div className="surface">
      <p role="status">미니홈피 보상을 불러오지 못했어요.</p>
      <button className="btn secondary" onClick={() => {
        setFailed(false);
        setAttempt(value => value + 1);
      }}>다시 불러오기</button>
    </div>;
  }
  if (!payload) return <p role="status">미니홈피를 불러오는 중이에요.</p>;

  return <iframe ref={frame} className="minihome-frame" title="나의 미니홈피" src={roomUrl}
    onLoad={event => event.currentTarget.contentWindow?.postMessage(
      {type: "moodwave:minihome-rewards", payload}, window.location.origin,
    )}/>;
}

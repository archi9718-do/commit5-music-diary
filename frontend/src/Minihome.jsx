import React, {useEffect, useRef, useState} from "react";
import {request} from "./api.js";

const roomUrl = `${import.meta.env.BASE_URL}minihome/index.html?moodwave`;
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
      <div><strong>받은 미니홈피 아이템</strong><p>보관함에서 확인할 수 있어요.</p></div>
    </div>}
    <button type="button" className="btn secondary" onClick={onOpen}>미니홈피 열기</button>
  </section>;
}

export default function Minihome() {
  const frame = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [payload, setPayload] = useState(null);
  const [failed, setFailed] = useState(false);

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
    async function loadRecordCount(event) {
      const source = frame.current?.contentWindow;
      const {type, month} = event.data ?? {};
      if (!source || event.source !== source || event.origin !== window.location.origin ||
          type !== "moodwave:minihome-record-count-request" ||
          typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;

      let count = null;
      try {
        const data = await request(`/me/records?month=${month}`);
        if (Array.isArray(data.records)) count = data.records.length;
      } catch {
        // A history error should leave the room and item rewards usable.
      }
      if (open && source === frame.current?.contentWindow) {
        source.postMessage({type: "moodwave:minihome-record-count", month, count}, window.location.origin);
      }
    }
    window.addEventListener("message", loadRecordCount);
    return () => {
      open = false;
      window.removeEventListener("message", loadRecordCount);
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

import { useState, useRef, useEffect } from "react";
import { locations } from "./care";

export function Avatar({ name, photo }) {
  return photo ? (
    <img className="initials" src={photo} alt="" />
  ) : (
    <span className="initials" aria-hidden="true">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => Array.from(n)[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Profile({ elder, close, save }) {
  const modal = useRef(),
    file = useRef();
  const [data, set] = useState({
    id: elder.id,
    name: elder.name,
    age: elder.age ?? "",
    location: elder.location || "",
    photo: elder.photo || "",
    contacts: elder.contacts || [],
  });
  const [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    const d = modal.current;
    d.showModal();
    return () => d.close();
  }, []);
  function update(fields) {
    warn("");
    set((d) => ({ ...d, ...fields }));
  }
  async function photo(e) {
    const image = e.target.files[0];
    if (!image) return;
    e.target.value = "";
    warn("");
    wait(true);
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(image.type) ||
        image.size > 10485760
      )
        throw Error();
      const bitmap = await createImageBitmap(image);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 320;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff6ed";
      ctx.fillRect(0, 0, 320, 320);
      const size = Math.min(bitmap.width, bitmap.height);
      ctx.drawImage(
        bitmap,
        (bitmap.width - size) / 2,
        (bitmap.height - size) / 2,
        size,
        size,
        0,
        0,
        320,
        320,
      );
      bitmap.close();
      update({ photo: canvas.toDataURL("image/jpeg", 0.86) });
    } catch {
      warn("Choose a readable JPG, PNG or WebP photo up to 10 MB.");
    } finally {
      wait(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    wait(true);
    warn("");
    try {
      await save({ ...data, age: data.age === "" ? null : Number(data.age) });
      close();
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={modal}
      className="profile"
      aria-labelledby="profile-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="profile-head">
          <h2 id="profile-title">Edit profile</h2>
          <button
            type="button"
            disabled={busy}
            onClick={close}
            aria-label="Close profile"
          >
            ×
          </button>
        </div>
        <small>
          {__HOSTED__ ? "Shared demo" : "Local demo"} · Use fictional details.
          Anyone with access to this app can view them.
        </small>
        <fieldset disabled={busy}>
          <div className="actions portrait">
            <Avatar {...data} />
            <input
              ref={file}
              hidden
              type="file"
              aria-label="Profile photo"
              accept="image/jpeg,image/png,image/webp"
              onChange={photo}
            />
            <button type="button" onClick={() => file.current.click()}>
              {data.photo ? "Change photo" : "Add photo"}
            </button>
            {data.photo && (
              <button type="button" onClick={() => update({ photo: "" })}>
                Remove photo
              </button>
            )}
          </div>
          <div className="identity">
            <label>
              Full name
              <input
                required
                maxLength={60}
                value={data.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label>
              Age
              <input
                type="number"
                min="1"
                max="125"
                value={data.age}
                onChange={(e) => update({ age: e.target.value })}
              />
            </label>
          </div>
          <label>
            Location
            <input
              list="cities"
              placeholder="City or town"
              maxLength={100}
              value={data.location}
              onChange={(e) => update({ location: e.target.value })}
            />
          </label>
          <datalist id="cities">
            {Object.keys(locations).map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <h3>Emergency contacts</h3>
          <small>
            Phone links open your dialer. SOS won’t call or message contacts
            automatically.
          </small>
          {data.contacts.map((c, i) => (
            <div className="contact" key={i}>
              <strong>Contact {i + 1}</strong>
              <button
                type="button"
                onClick={() =>
                  update({ contacts: data.contacts.filter((_, j) => i !== j) })
                }
              >
                Remove
              </button>
              {["name", "relationship", "phone"].map((k, j) => (
                <label key={k}>
                  {["Contact name", "Relationship", "Phone number"][j]}
                  <input
                    required={k !== "relationship"}
                    maxLength={[60, 40, 30][j]}
                    type={k === "phone" ? "tel" : "text"}
                    value={c[k]}
                    onChange={(e) =>
                      update({
                        contacts: data.contacts.map((item, index) =>
                          index === i ? { ...item, [k]: e.target.value } : item,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ))}
          {data.contacts.length < 8 && (
            <button
              type="button"
              onClick={() =>
                update({
                  contacts: [
                    ...data.contacts,
                    { name: "", relationship: "", phone: "" },
                  ],
                })
              }
            >
              + Add contact
            </button>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="actions profile-save">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !data.name.trim()}>
            Save changes
          </button>
        </div>
      </form>
    </dialog>
  );
}

const streets = [
  ["Hoa Mai", "Phường Cầu Kiệu", "TP. Hồ Chí Minh"],
  ["Trúc Bạch", "Phường Ba Đình", "Hà Nội"],
  ["Nguyễn Văn Linh", "Phường Hải Châu", "Đà Nẵng"],
  ["Lý Tự Trọng", "Phường Ninh Kiều", "Cần Thơ"],
  ["Lê Lợi", "Phường Sài Gòn", "TP. Hồ Chí Minh"],
  ["Hàng Bạc", "Phường Hoàn Kiếm", "Hà Nội"],
];

export function showcaseDelivery(profileId) {
  const match = /^showcase-user-(\d+)$/.exec(profileId);
  if (!match) throw new Error("Unexpected fixture profile");
  const i = Number(match[1]);
  const [street, wardName, provinceName] = streets[i % streets.length];
  const addressLine = `${12 + ((i * 17) % 91)}/${3 + i} ${street}`;
  return {
    // Fixtures only. Never use these synthetic numbers for calls or SMS.
    phone: ["032", "056", "070", "081", "090", "097"][i % 6] +
      String(1000000 + ((1734201 + i * 731597) % 9000000)),
    addressLine,
    wardName,
    provinceName,
    address: [addressLine, wardName, provinceName].join(", "),
  };
}

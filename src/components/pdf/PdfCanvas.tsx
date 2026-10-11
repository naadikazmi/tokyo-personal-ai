import { Text } from "react-native";
export function PdfCanvas({ file, page }: { file: File; page: number }) {
  return (
    <Text>
      PDF page {page}: {file.name}
    </Text>
  );
}

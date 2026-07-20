export interface Transaction {
  id?: number;
  amount: number;        // 원 단위 정수
  description: string;   // 가맹점/내용
  category: string;      // 카테고리 이름
  rawText: string;       // 원본 입력
  date: string;          // ISO yyyy-mm-dd
  createdAt: number;     // epoch ms
}

export interface CategoryRule {
  id?: number;
  keyword: string;       // 소문자 비교용
  category: string;
  source: "default" | "user";
}

export interface Settings {
  id?: number;           // 항상 1
  monthlyIncome: number; // 원
}

export interface Category {
  name: string;
  icon: string;          // tabler icon 이름
  color: string;         // tailwind 색 키
}

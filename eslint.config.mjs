import next from "eslint-config-next";

const konfiguracja = [...next, { ignores: [".next/**", "node_modules/**", "src/generated/**"] }];

export default konfiguracja;

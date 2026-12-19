import Image from "next/image";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { mediaUrl } from "@/data/media";
import { pageMetadata } from "@/data/seo";
import { RegistrationForm } from "./registration-form";
import styles from "./register.module.css";

export const metadata = pageMetadata(
  "/account/register", "註冊遊戲帳號",
  "使用電子信箱免費註冊紙鴉牌遊戲帳號。驗證完成後，回到遊戲用同一個信箱登入，和朋友一起線上對戰。",
);

export default function RegisterPage() {
  return <>
    <SiteHeader />
    <main id="main-content" className={styles.main}>
      <Image src={mediaUrl("/media/screens/town.webp")} alt="" fill sizes="100vw"
        loading="eager" fetchPriority="high" className={styles.scene} />
      <div className={styles.content}>
        <RegistrationForm />
      </div>
    </main>
    <SiteFooter />
  </>;
}

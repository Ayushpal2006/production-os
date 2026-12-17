/** The warm yellow ground behind the hiring pages only. */
export default function HiringLayout({ children }: LayoutProps<"/hiring">) {
  return (
    <>
      <div aria-hidden className="fixed inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_100%_0%,#fde9a9,transparent_70%),radial-gradient(50rem_40rem_at_0%_100%,#fdf0c4,transparent_70%)]" />
      {children}
    </>
  );
}
